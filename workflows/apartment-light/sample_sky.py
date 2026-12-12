"""웹 집 꾸미기 채광 검토용 서울 가상 관측점. 공개 천문 수치만 가져온다."""
import csv
import json
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta
from pathlib import Path

SITE = (126.978, 37.5665, 0.055)  # 경도, 위도, 기준 타원체 위 높이(km)
DAYS = ('2026-03-20', '2026-06-21', '2026-09-26', '2026-12-22')


def query(date, target):
    start = datetime.fromisoformat(date) - timedelta(hours=9)
    stamp = '%Y-%m-%d %H:%M'
    params = dict(COMMAND=target, EPHEM_TYPE='OBSERVER', OBJ_DATA='NO',
                  CENTER='coord@399', COORD_TYPE='GEODETIC',
                  SITE_COORD=','.join(map(str, SITE)), START_TIME=start.strftime(stamp),
                  STOP_TIME=(start + timedelta(days=1)).strftime(stamp), STEP_SIZE='15 m',
                  QUANTITIES='4,10', CSV_FORMAT='YES', ANG_FORMAT='DEG', APPARENT='AIRLESS')
    args = urllib.parse.urlencode({k: f"'{v}'" for k, v in params.items()}, quote_via=urllib.parse.quote)
    with urllib.request.urlopen('https://ssd.jpl.nasa.gov/api/horizons.api?format=json&' + args, timeout=25) as r:
        payload = json.load(r)
    text = payload['result']
    assert 'Azi_(a-app)' in text and 'Illu%' in text and 'AIRLESS' in text
    rows = list(csv.reader(text.split('$$SOE')[1].split('$$EOE')[0].strip().splitlines()))
    assert len(rows) == 97
    result = []
    for k, row in enumerate(rows[:-1]):
        assert row[0].strip() == (start + timedelta(minutes=15*k)).strftime('%Y-%b-%d %H:%M')
        az, alt = map(float, row[3:5])
        assert 0 <= az <= 360 and -90 <= alt <= 90
        result.append([az, alt] + ([float(row[5])] if target == '301' else []))
    return result


if __name__ == '__main__':
    data = {}
    for date in DAYS:
        print(date, flush=True)
        sun = query(date, '10')
        time.sleep(1)
        moon = query(date, '301')
        time.sleep(1)
        data[date] = [s+m for s, m in zip(sun, moon)]
    Path(__file__).with_name('sky.js').write_text(
        '// NASA/JPL Horizons. Seoul, KST 00:00..23:45. 15 min. Sun az, alt, Moon az, alt, illuminated %.\n'
        'const SKY = {\n' + ',\n'.join(f'  "{d}": ' + json.dumps(v, separators=(',', ':')) for d,v in data.items())
        + '\n};\n', encoding='utf-8')
