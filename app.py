import joblib
import pandas as pd
from fastapi import HTTPException, FastAPI
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware

saved = joblib.load('model.pkl')
model = saved['model']
columns = saved['columns']
complexes = saved['complexes']
latest_ym = saved['latest_ym']
trades = saved['trades']

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get('/complexes')
def get_complexes():
  result = complexes.reset_index().rename(columns={'index': 'complex_id'})
  return result.to_dict(orient='records')

class PredictRequest(BaseModel):
  complex_id: int
  area: float
  floor: int

@app.post('/predict')
def predict(req: PredictRequest):
  if req.complex_id < 0 or req.complex_id >= len(complexes):
    raise HTTPException(status_code=404, detail= '없는 단지입니다.')

  c = complexes.iloc[req.complex_id]

  if req.area not in c['areas']:
    raise HTTPException(status_code=400, detail='이 단지에 없는 면적입니다.')

  if req.floor < 1 or req.floor > c['max_floor']:
    raise HTTPException(status_code=400, detail='이 단지의 층 범위를 벗어났습니다.')

  row = pd.DataFrame([{
    '전용면적(㎡)': req.area,
    '건축년도': c['건축년도'],
    '층': req.floor,
    '시군구': c['시군구'],
    '계약년월': latest_ym,
    'x': c['x'],
    'y': c['y'],
  }])

  row = pd.get_dummies(row).reindex(columns=columns, fill_value=0)
  price = model.predict(row)[0]
  return {'price': round(float(price))}

@app.get('/complexes/{complex_id}/trades')
def get_trades(complex_id: int, area: float):
  if complex_id < 0 or complex_id >= len(complexes):
    raise HTTPException(status_code=404, detail='없는 단지입니다.')

  result = trades[(trades['complex_id'] == complex_id) & (trades['전용면적(㎡)'] == area)]
  result = result.sort_values(['계약년월', '계약일'], ascending=False).head(5)
  result = result.rename(columns={
    '계약년월': 'ym',
    '계약일': 'day',
    '층': 'floor',
    '거래금액(만원)': 'price',
  })
  return result[['ym', 'day', 'floor', 'price']].to_dict(orient='records')