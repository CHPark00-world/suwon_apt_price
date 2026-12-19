import getpass
import time

import pandas as pd
import requests

key = getpass.getpass('VWorld key: ').strip()


def get_coord(address):
    params = {
        'service': 'address',
        'request': 'getcoord',
        'version': '2.0',
        'crs': 'epsg:4326',
        'type': 'parcel',
        'address': address,
        'format': 'json',
        'key': key,
    }
    try:
        res = requests.get('https://api.vworld.kr/req/address', params=params, timeout=10)
        data = res.json()
    except Exception:
        return None, None

    if data['response']['status'] != 'OK':
        return None, None

    point = data['response']['result']['point']
    return float(point['x']), float(point['y'])


complexes = pd.read_csv('complexes.csv', encoding='utf-8-sig')

xs = []
ys = []
for i, address in enumerate(complexes['주소']):
    x, y = get_coord(address)
    xs.append(x)
    ys.append(y)
    if (i + 1) % 50 == 0:
        print(i + 1, '/', len(complexes))
    time.sleep(0.1)

complexes['x'] = xs
complexes['y'] = ys
complexes.to_csv('complexes_coords.csv', index=False, encoding='utf-8-sig')

print('좌표를 못 구한 단지:', complexes['x'].isna().sum())