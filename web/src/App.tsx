import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Tooltip } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

const API = 'http://127.0.0.1:8000';

type Complex = {
  complex_id: number;
  단지명: string;
  주소: string;
  시군구: string;
  건축년도: number;
  x: number;
  y: number;
  areas: number[];
  max_floor: number;
};

function formatPrice(manwon: number) {
  const eok = Math.floor(manwon / 10000);
  const rest = manwon % 10000;
  if (eok === 0) return `${rest.toLocaleString()}만 원`;
  if (rest === 0) return `${eok}억 원`;
  return `${eok}억 ${rest.toLocaleString()}만 원`;
}

function App() {
  const [complexes, setComplexes] = useState<Complex[]>([]);
  const [selected, setSelected] = useState<Complex | null>(null);
  const [area, setArea] = useState(0);
  const [floor, setFloor] = useState('1');
  const [price, setPrice] = useState<number | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`${API}/complexes`)
      .then((res) => res.json())
      .then((data) => setComplexes(data));
  }, []);

  const handleSelect = (c: Complex) => {
    setSelected(c);
    setArea(c.areas[0]);
    setFloor(String(Math.min(10, c.max_floor)));
    setPrice(null);
    setError('');
  };

  const handlePredict = async () => {
    if (!selected) return;
    setError('');
    setPrice(null);

    const res = await fetch(`${API}/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        complex_id: selected.complex_id,
        area: area,
        floor: Number(floor),
      }),
    });
    const data = await res.json();

    if (!res.ok) {
      setError(data.detail ?? '요청을 처리하지 못했습니다.');
      return;
    }
    setPrice(data.price);
  };

  return (
    <div style={{ position: 'relative' }}>
      <MapContainer
        center={[37.2636, 127.0286]}
        zoom={12}
        preferCanvas
        style={{ height: '100vh', width: '100%' }}
      >
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {complexes.map((c) => (
          <CircleMarker
            key={c.complex_id}
            center={[c.y, c.x]}
            radius={6}
            eventHandlers={{ click: () => handleSelect(c) }}
            pathOptions={{
              color: '#ffffff',
              weight: 1.5,
              fillColor: '#2563eb',
              fillOpacity: 0.9,
            }}
          >
            <Tooltip>{c.단지명}</Tooltip>
          </CircleMarker>
        ))}
      </MapContainer>

      {selected && (
        <div
          style={{
            position: 'absolute',
            top: 16,
            right: 16,
            zIndex: 1000,
            width: 280,
            padding: 16,
            background: '#ffffff',
            borderRadius: 12,
            boxShadow: '0 2px 12px rgba(0, 0, 0, 0.2)',
          }}
        >
          <h3 style={{ margin: '0 0 8px' }}>{selected.단지명}</h3>
          <p style={{ margin: '0 0 4px' }}>{selected.주소}</p>
          <p style={{ margin: '0 0 12px' }}>{selected.건축년도}년 준공</p>

          <label style={{ display: 'block', marginBottom: 8 }}>
            전용면적
            <select
              value={area}
              onChange={(e) => setArea(Number(e.target.value))}
              style={{ display: 'block', width: '100%', boxSizing: 'border-box', padding: 6 }}
            >
              {selected.areas.map((a) => (
                <option key={a} value={a}>
                  {a}㎡
                </option>
              ))}
            </select>
          </label>

          <label style={{ display: 'block', marginBottom: 12 }}>
            층 (1~{selected.max_floor}층)
            <input
              type="number"
              min={1}
              max={selected.max_floor}
              value={floor}
              onChange={(e) => setFloor(e.target.value)}
              style={{ display: 'block', width: '100%', boxSizing: 'border-box', padding: 6 }}
            />
          </label>

          <button onClick={handlePredict} style={{ width: '100%', padding: 8 }}>
            예상가 보기
          </button>

          {error && <p style={{ margin: '12px 0 0', color: '#dc2626' }}>{error}</p>}

          {price !== null && (
            <div style={{ marginTop: 12 }}>
              <strong style={{ fontSize: 20 }}>약 {formatPrice(price)}</strong>
              <p style={{ margin: '4px 0 0', fontSize: 12, color: '#666666' }}>
                최근 시세 기준 추정치이며, 실제 거래가와 평균 3,500만 원 안팎 차이 날 수 있습니다.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default App;