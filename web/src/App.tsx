import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Tooltip } from 'react-leaflet';
import type { Map as LeafletMap } from 'leaflet';
import 'leaflet/dist/leaflet.css';

const API = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000';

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

type Trade = {
  ym: number;
  day: number;
  floor: number;
  price: number;
};

function formatPrice(manwon: number) {
  const eok = Math.floor(manwon / 10000);
  const rest = manwon % 10000;
  if (eok === 0) return `${rest.toLocaleString()}만 원`;
  if (rest === 0) return `${eok}억 원`;
  return `${eok}억 ${rest.toLocaleString()}만 원`;
}

function formatDate(ym: number, day: number) {
  const year = Math.floor(ym / 100);
  const month = ym % 100;
  return `${year}.${month}.${day}`;
}

function App() {
  const [complexes, setComplexes] = useState<Complex[]>([]);
  const [serverReady, setServerReady] = useState(false);
  const [selected, setSelected] = useState<Complex | null>(null);
  const [area, setArea] = useState(0);
  const [floor, setFloor] = useState('1');
  const [price, setPrice] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [trades, setTrades] = useState<Trade[]>([]);
  const [query, setQuery] = useState('');
  const [map, setMap] = useState<LeafletMap | null>(null);

  useEffect(() => {
    let cancelled = false;

    // 1) 화면에 들어 있는 단지 목록 파일로 점을 먼저 그린다
    fetch('/complexes.json')
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) setComplexes((prev) => (prev.length === 0 ? data : prev));
      })
      .catch(() => {});

    // 2) 서버가 응답하면 서버의 목록으로 바꾼다 (실패하면 5초 뒤 다시 시도)
    const load = async () => {
      try {
        const res = await fetch(`${API}/complexes`);
        if (!res.ok) throw new Error('서버 응답 오류');
        const data = await res.json();
        if (!cancelled) {
          setComplexes(data);
          setServerReady(true);
        }
      } catch {
        if (!cancelled) setTimeout(load, 5000);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selected || !serverReady) return;
    fetch(`${API}/complexes/${selected.complex_id}/trades?area=${area}`)
      .then((res) => res.json())
      .then((data) => setTrades(data))
      .catch(() => {});
  }, [selected, area, serverReady]);

  const handleSelect = (c: Complex) => {
    setSelected(c);
    setArea(c.areas[0]);
    setFloor(String(Math.min(10, c.max_floor)));
    setPrice(null);
    setError('');
    setTrades([]);
  };

  const handleSearchPick = (c: Complex) => {
    handleSelect(c);
    setQuery('');
    map?.flyTo([c.y, c.x], 16);
  };

  const handlePredict = async () => {
    if (!selected) return;
    setError('');
    setPrice(null);

    try {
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
    } catch {
      setError('서버가 아직 준비 중입니다. 잠시 뒤 다시 눌러 주세요.');
    }
  };

  const keyword = query.trim();
  const results =
    keyword === '' ? [] : complexes.filter((c) => c.단지명.includes(keyword)).slice(0, 8);

  const tradeAvg =
    trades.length > 0
      ? Math.round(trades.reduce((sum, t) => sum + t.price, 0) / trades.length)
      : null;
  const gap = price !== null && tradeAvg !== null ? (price - tradeAvg) / tradeAvg : null;
  const showWarning = gap !== null && Math.abs(gap) > 0.2;

  return (
    <div style={{ position: 'relative' }}>
      <MapContainer
        ref={setMap}
        center={[37.2636, 127.0286]}
        zoom={12}
        preferCanvas
        style={{ height: '100vh', width: '100%' }}
      >
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {complexes.map((c) => {
          const isSelected = selected?.complex_id === c.complex_id;
          return (
            <CircleMarker
              key={c.complex_id}
              center={[c.y, c.x]}
              radius={isSelected ? 9 : 6}
              eventHandlers={{ click: () => handleSelect(c) }}
              pathOptions={{
                color: '#ffffff',
                weight: 1.5,
                fillColor: isSelected ? '#dc2626' : '#2563eb',
                fillOpacity: 0.9,
              }}
            >
              <Tooltip>{c.단지명}</Tooltip>
            </CircleMarker>
          );
        })}
      </MapContainer>

      {!serverReady && (
        <div
          style={{
            position: 'absolute',
            bottom: 32,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 1000,
            padding: '12px 20px',
            background: '#1f2937',
            color: '#ffffff',
            borderRadius: 8,
            fontSize: 14,
            textAlign: 'center',
          }}
        >
          예측 서버를 깨우는 중입니다.
          <br />
          예상가와 실거래가는 1분쯤 뒤부터 볼 수 있어요.
        </div>
      )}

      <div
        style={{
          position: 'absolute',
          top: 16,
          left: 60,
          zIndex: 1000,
          width: 260,
        }}
      >
        <input
          type="text"
          placeholder="단지 이름 검색"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{
            width: '100%',
            boxSizing: 'border-box',
            padding: 10,
            border: '1px solid #cccccc',
            borderRadius: 8,
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.15)',
          }}
        />
        {results.length > 0 && (
          <div
            style={{
              marginTop: 4,
              background: '#ffffff',
              borderRadius: 8,
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.15)',
              overflow: 'hidden',
            }}
          >
            {results.map((c) => (
              <div
                key={c.complex_id}
                onClick={() => handleSearchPick(c)}
                style={{ padding: '8px 10px', cursor: 'pointer', borderBottom: '1px solid #f0f0f0' }}
              >
                <div style={{ fontSize: 14 }}>{c.단지명}</div>
                <div style={{ fontSize: 12, color: '#666666' }}>
                  {c.시군구.replace('경기도 수원시 ', '')}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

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
              onChange={(e) => {
                setArea(Number(e.target.value));
                setPrice(null);
              }}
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

              {showWarning && gap !== null && tradeAvg !== null ? (
                <p
                  style={{
                    margin: '8px 0 0',
                    padding: 8,
                    fontSize: 12,
                    color: '#92400e',
                    background: '#fef3c7',
                    borderRadius: 6,
                  }}
                >
                  예상가가 최근 실거래 평균({formatPrice(tradeAvg)})보다{' '}
                  {Math.abs(Math.round(gap * 100))}% {gap > 0 ? '높습니다' : '낮습니다'}. 거래가
                  드문 단지는 예측이 부정확할 수 있으니 아래 실거래가를 우선 참고하세요.
                </p>
              ) : (
                <p style={{ margin: '4px 0 0', fontSize: 12, color: '#666666' }}>
                  최근 시세 기준 추정치이며, 실제 거래가와 평균 3,600만 원 안팎 차이 날 수 있습니다.
                </p>
              )}
            </div>
          )}

          {trades.length > 0 && (
            <div style={{ marginTop: 16, borderTop: '1px solid #e5e5e5', paddingTop: 12 }}>
              <p style={{ margin: '0 0 6px', fontSize: 13, fontWeight: 600 }}>
                이 면적의 최근 실거래
              </p>
              {trades.map((t, i) => (
                <div
                  key={i}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 13,
                    padding: '2px 0',
                  }}
                >
                  <span style={{ color: '#666666' }}>
                    {formatDate(t.ym, t.day)} · {t.floor}층
                  </span>
                  <span>{formatPrice(t.price)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default App;