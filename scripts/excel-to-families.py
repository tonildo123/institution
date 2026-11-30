#!/usr/bin/env python3
"""Convierte los Excel de "Listado alumnos y padres" al JSON que carga functions/scripts/import-families.mjs.

Uso (requiere `pip install xlrd openpyxl`):
    python3 scripts/excel-to-families.py "Listado secundario.xls" "PRIMARIO Listado.xls" --out familias.json

El JSON contiene DNIs: guardalo FUERA del repositorio.

Hojas reconocidas (una por curso):
    SALA 4 A   -> inicial    sala-4-tm   (A = turno mañana, B = turno tarde)
    1° GRADO B -> primario   grado-1-tt
    3° Año     -> secundario sec-3
Columnas: DNI | Apellido y Nombre | Padre | DNI Padre | Madre | DNI Madre
"""
import argparse
import json
import re
import sys
import unicodedata

TURNOS = {'A': 'tm', 'B': 'tt'}


def plain(text):
    return unicodedata.normalize('NFKD', str(text)).encode('ascii', 'ignore').decode().upper().strip()


def placement(sheet_name):
    name = plain(sheet_name)
    m = re.fullmatch(r'SALA\s*(\d)\s*([AB])', name)
    if m and m.group(1) in '345':
        return 'inicial', f'sala-{m.group(1)}-{TURNOS[m.group(2)]}'
    m = re.fullmatch(r'(\d)\s*\W*\s*GRADO\s*([AB])', name)
    if m and m.group(1) in '123456':
        return 'primario', f'grado-{m.group(1)}-{TURNOS[m.group(2)]}'
    m = re.fullmatch(r'(\d)\s*\W*\s*ANO', name)
    if m and m.group(1) in '123456':
        return 'secundario', f'sec-{m.group(1)}'
    return None


def clean_dni(value):
    if value is None:
        return None
    if isinstance(value, float):
        value = int(value)
    digits = re.sub(r'\D', '', str(value))
    return digits if re.fullmatch(r'\d{7,8}', digits) else None


def clean_name(value):
    text = re.sub(r'\s+', ' ', str(value or '')).strip(' -')
    return text.title() if text else ''


def read_sheets(path):
    with open(path, 'rb') as handle:
        is_xlsx = handle.read(2) == b'PK'
    if is_xlsx:
        import openpyxl
        # Se abre como archivo: openpyxl rechaza por extensión los .xlsx guardados como .xls.
        workbook = openpyxl.load_workbook(open(path, 'rb'), read_only=True, data_only=True)
        return [(ws.title, [list(row) for row in ws.iter_rows(values_only=True)]) for ws in workbook.worksheets]
    import xlrd
    workbook = xlrd.open_workbook(path)
    return [(sh.name, [sh.row_values(i) for i in range(sh.nrows)]) for sh in workbook.sheets()]


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('files', nargs='+')
    parser.add_argument('--out', required=True)
    parser.add_argument('--sin-acceso-secundario', action='store_true',
                        help='No crear cuenta propia para los alumnos de secundario')
    args = parser.parse_args()

    families, warnings, seen = [], [], {}
    for path in args.files:
        for sheet, rows in read_sheets(path):
            place = placement(sheet)
            if not place:
                warnings.append(f'{path} / {sheet}: hoja no reconocida, se omite')
                continue
            level, curso_id = place
            for index, row in enumerate(rows[1:], start=2):
                row = list(row) + [None] * 6
                if not any(cell not in (None, '') for cell in row[:6]):
                    continue
                if any(plain(cell or '').startswith('TOTAL') for cell in row[:2]):  # fila de totales al pie de cada hoja
                    continue
                where = f'{sheet} fila {index}'
                dni, name = clean_dni(row[0]), clean_name(row[1])
                if not dni or not name:
                    warnings.append(f'{where}: alumno sin DNI o nombre válido, se omite')
                    continue
                if dni in seen:
                    warnings.append(f'{where}: alumno DNI {dni} repetido (ya en {seen[dni]}), se omite')
                    continue
                seen[dni] = where
                tutors = []
                for tutor_name, tutor_dni in ((row[2], row[3]), (row[4], row[5])):
                    tutor = {'dni': clean_dni(tutor_dni), 'displayName': clean_name(tutor_name)}
                    if tutor['dni'] and tutor['displayName'] and tutor['dni'] != dni:
                        if all(t['dni'] != tutor['dni'] for t in tutors):
                            tutors.append(tutor)
                    elif tutor['displayName'] or tutor_dni not in (None, '', 0, 0.0):
                        warnings.append(f'{where}: tutor "{tutor["displayName"] or "-"}" sin DNI válido, se omite')
                access = level == 'secundario' and not args.sin_acceso_secundario
                if not tutors and not access:
                    warnings.append(f'{where}: alumno {name} sin tutores con DNI válido, no se puede cargar')
                    continue
                families.append({
                    'student': {'dni': dni, 'displayName': name, 'level': level, 'cursoId': curso_id},
                    'tutors': tutors,
                    'studentAccess': access,
                    'source': where,
                })

    with open(args.out, 'w', encoding='utf-8') as handle:
        json.dump({'families': families, 'warnings': warnings}, handle, ensure_ascii=False, indent=1)
    tutors = {t['dni'] for f in families for t in f['tutors']}
    print(f'{len(families)} alumnos, {len(tutors)} tutores distintos, {len(warnings)} avisos -> {args.out}')
    for warning in warnings:
        print('  -', warning)


if __name__ == '__main__':
    sys.exit(main())
