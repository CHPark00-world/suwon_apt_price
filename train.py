import pandas as pd 
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error
import joblib
import os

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

X = suwon_df[['전용면적(㎡)', '건축년도', '층', '시군구', '계약년월', 'x', 'y']]
y = suwon_df['거래금액(만원)']
X = pd.get_dummies(X)

ym = suwon_df['계약년월']
X_train = X[ym <= 202610]
y_train = y[ym <= 202610]
X_val = X[ym >= 202611]
y_val = y[ym >= 202611]

model = RandomForestRegressor(n_estimators=30, min_samples_leaf=2, random_state=42)
model.fit(X_train, y_train)
pred = model.predict(X_val)

print('MAE:', mean_absolute_error(y_val, pred))
print('치우침:', (y_val - pred).mean())

complex_info = (
    suwon_df[['단지명', '주소', '시군구', '건축년도', 'x', 'y']]
    .sort_values('건축년도', ascending=False, kind='stable')
    .drop_duplicates(subset=['단지명', '주소'])
    .reset_index(drop=True)
)
latest_ym = suwon_df['계약년월'].max()

area_info = (
    suwon_df.groupby(['단지명', '주소'])
    .agg(
        areas=('전용면적(㎡)', lambda s: sorted(s.unique())),
        max_floor=('층', 'max'),
    )
    .reset_index()
)

complex_info = complex_info.merge(area_info, on=['단지명', '주소'], how='left')
os.makedirs('web/public', exist_ok=True)
complex_info.reset_index().rename(columns={'index': 'complex_id'}).to_json(
  'web/public/complexes.json', orient='records', force_ascii=False
)
print('complexes.json 저장완료')
complex_ids = complex_info.reset_index()[['index', '단지명', '주소']].rename(columns={'index': 'complex_id'})

trades = suwon_df.merge(complex_ids, on=['단지명', '주소'], how='left')
trades = trades[['complex_id', '전용면적(㎡)', '층', '계약년월', '계약일', '거래금액(만원)']]

print(trades.shape)
print(trades['complex_id'].isna().sum())

final_model = RandomForestRegressor(n_estimators=30, min_samples_leaf=2, random_state=42)
final_model.fit(X, y)

joblib.dump({'model': final_model, 'columns': list(X.columns), 'complexes': complex_info, 'latest_ym': latest_ym, 'trades': trades }, 'model.pkl', compress=3)
print('model.pkl 저장완료')