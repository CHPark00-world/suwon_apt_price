import pandas as pd 
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error

def load_gu(path):
  df = pd.read_csv(path, encoding='cp949', skiprows=15)
  df['거래금액(만원)'] = df['거래금액(만원)'].str.replace(',', '').astype(int)
  df = df[df['해제사유발생일'] == '-']
  df = df[df['거래유형'] == '중개거래']
  return df

suwon_df = pd.concat([
  load_gu('data/gwonseon_2024.csv'),
  load_gu('data/gwonseon_2025.csv'),
  load_gu('data/gwonseon_2026.csv'),
  load_gu('data/paldal_2024.csv'),
  load_gu('data/paldal_2025.csv'),
  load_gu('data/paldal_2026.csv'),
  load_gu('data/jangan_2024.csv'),
  load_gu('data/jangan_2025.csv'),
  load_gu('data/jangan_2026.csv'),
  load_gu('data/yeongtong_2024.csv'),
  load_gu('data/yeongtong_2025.csv'),
  load_gu('data/yeongtong_2026.csv'),
], ignore_index=True)

suwon_df['주소'] = suwon_df['시군구'] + ' ' + suwon_df['번지']

coords = pd.read_csv('data/complexes_coords.csv')
suwon_df = suwon_df.merge(coords, on=['단지명', '주소'], how='left')

suwon_df = suwon_df.sort_values(['계약년월', '계약일']).reset_index(drop=True)

suwon_df['㎡당가격'] = suwon_df['거래금액(만원)'] / suwon_df['전용면적(㎡)']

suwon_df['단지직전가'] = (
    suwon_df.groupby(['단지명', '주소'])['㎡당가격']
    .transform(lambda s: s.shift(1).rolling(3, min_periods=1).mean())
)

ym = suwon_df['계약년월']
is_val = ym >= 202611

last_known = (
    suwon_df[~is_val]
    .groupby(['단지명', '주소'])['㎡당가격']
    .apply(lambda s: s.tail(3).mean())
    .reset_index(name='기준가')
)
suwon_df = suwon_df.merge(last_known, on=['단지명', '주소'], how='left')

is_val = suwon_df['계약년월'] >= 202611
suwon_df.loc[is_val, '단지직전가'] = suwon_df.loc[is_val, '기준가']
suwon_df['단지직전가'] = suwon_df['단지직전가'].fillna(-1)

X = suwon_df[['전용면적(㎡)', '건축년도', '층', '시군구', '계약년월', 'x', 'y', '단지직전가']]
y = suwon_df['거래금액(만원)']
X = pd.get_dummies(X)

X_train = X[~is_val]
y_train = y[~is_val]
X_val = X[is_val]
y_val = y[is_val]

model = RandomForestRegressor(random_state=42)
model.fit(X_train, y_train)
pred = model.predict(X_val)

print('MAE:', mean_absolute_error(y_val, pred))
print('치우침:', (y_val - pred).mean())