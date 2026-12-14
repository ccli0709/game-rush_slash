import { useRef, useState } from 'react';
import { Download, Image as ImageIcon, RotateCcw, Save, Upload, X } from 'lucide-react';
import {
  BG_THEMES,
  DEFAULT_ENEMY_BASE_STATS,
  getEnemyBaseStats,
  TEXTURE_SLOTS,
  type EnemyKind,
  type EnemyStatsMap,
  type TextureCategory,
  type TextureKey,
  type TextureMap,
} from '../core/index.ts';
import { getDefaultTextureDataUrl } from '../renderer/defaultTextures.ts';

interface TextureManagerModalProps {
  initialTextures: TextureMap;
  initialEnemyStats?: EnemyStatsMap;
  onSave: (nextTextures: TextureMap, nextEnemyStats: EnemyStatsMap) => Promise<void>;
  onClose: () => void;
}

const TEXTURE_KEY_TO_ENEMY_KIND: Partial<Record<TextureKey, EnemyKind>> = {
  enemy_walker: 'walker',
  enemy_flyer: 'flyer',
  enemy_charger: 'charger',
  enemy_turret: 'turret',
  boss_shogun: 'boss_shogun',
  boss_oni: 'boss_oni',
};

const TABS: Array<{ key: TextureCategory; label: string }> = [
  { key: 'background', label: '背景' },
  { key: 'entity', label: '主角' },
  { key: 'enemy', label: '怪物' },
  { key: 'terrain', label: '地形' },
  { key: 'boss', label: 'BOSS' },
  { key: 'treasure', label: '寶物' },
];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('讀取圖片失敗'));
    reader.readAsDataURL(file);
  });
}

function downloadDataUrl(filename: string, dataUrl: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  a.click();
}

export function TextureManagerModal({
  initialTextures,
  initialEnemyStats,
  onSave,
  onClose,
}: TextureManagerModalProps) {
  const [draft, setDraft] = useState<TextureMap>(() => ({ ...initialTextures }));
  const [statsDraft, setStatsDraft] = useState<EnemyStatsMap>(() => {
    const out: EnemyStatsMap = {};
    if (initialEnemyStats) {
      for (const [k, v] of Object.entries(initialEnemyStats)) {
        out[k] = { ...v };
      }
    }
    return out;
  });
  const [activeTab, setActiveTab] = useState<TextureCategory>('background');
  const [activeKey, setActiveKey] = useState<TextureKey | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showMsg = (msg: string) => {
    setMessage(msg);
    setTimeout(() => setMessage((cur) => (cur === msg ? null : cur)), 2500);
  };

  const handleUploadChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeKey) return;
    if (!file.type.startsWith('image/')) {
      showMsg('請選擇圖片檔案（PNG / JPG / WebP）');
      return;
    }
    if (file.size > 1024 * 1024 * 1.5) {
      showMsg('圖片超過 1.5MB，建議縮小尺寸以利 IndexedDB 儲存');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setDraft((prev) => ({ ...prev, [activeKey]: dataUrl }));
      showMsg(`已暫存覆寫：${activeKey}`);
    } catch {
      showMsg('讀取圖片失敗');
    }
  };

  const handleResetOne = (key: TextureKey) => {
    setDraft((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleResetAll = () => {
    setDraft({});
    setStatsDraft({});
    showMsg('已全部重設為預設貼圖與怪物屬性（請記得儲存）');
  };

  const handleSave = async () => {
    await onSave(draft, statsDraft);
    showMsg('已儲存貼圖與屬性設定至專案！');
  };

  const updateEnemyStat = (kind: EnemyKind, field: 'hp' | 'damage', value: number) => {
    setStatsDraft((prev) => {
      const base = getEnemyBaseStats(kind, prev);
      const nextVal =
        field === 'hp'
          ? Math.max(1, Math.round(value || DEFAULT_ENEMY_BASE_STATS[kind].hp))
          : Math.max(0.5, Math.round((value || DEFAULT_ENEMY_BASE_STATS[kind].damage) * 2) / 2);
      return {
        ...prev,
        [kind]: {
          ...base,
          [field]: nextVal,
        },
      };
    });
  };

  const currentSlots = TEXTURE_SLOTS.filter((s) => s.category === activeTab);

  const renderSlotCard = (slot: (typeof TEXTURE_SLOTS)[number]) => {
    const customUrl = draft[slot.key];
    const previewUrl = customUrl ?? getDefaultTextureDataUrl(slot.key);
    const isCustom = Boolean(customUrl);
    return (
      <div
        key={slot.key}
        style={{
          background: '#111827',
          border: `1px solid ${isCustom ? '#a855f7' : '#1e293b'}`,
          borderRadius: 10,
          padding: 12,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#e2e8f0' }}>
            {slot.label}
          </span>
          <span
            style={{
              fontSize: 10,
              padding: '2px 6px',
              borderRadius: 4,
              background: isCustom ? 'rgba(168, 85, 247, 0.28)' : 'rgba(15, 23, 42, 0.9)',
              color: isCustom ? '#e9d5ff' : '#94a3b8',
              border: `1px solid ${isCustom ? '#a855f7' : '#334155'}`,
              whiteSpace: 'nowrap',
            }}
          >
            {isCustom ? '自訂' : 'SFC 預設'}
          </span>
        </div>

        <div
          style={{
            height: activeTab === 'background' ? 120 : activeTab === 'boss' ? 132 : 84,
            background: 'repeating-conic-gradient(#1e293b 0% 25%, #0f172a 0% 50%) 50% / 16px 16px',
            borderRadius: 6,
            display: 'grid',
            placeItems: 'center',
            overflow: 'hidden',
          }}
        >
          <img
            src={previewUrl}
            alt={slot.label}
            style={{
              maxWidth: '100%',
              maxHeight: '100%',
              width: activeTab === 'background' ? '100%' : 'auto',
              height: activeTab === 'background' ? '100%' : activeTab === 'boss' ? '116px' : '68px',
              objectFit: activeTab === 'background' ? 'cover' : 'contain',
              imageRendering: 'pixelated',
            }}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: '#64748b' }}>
          <span>建議 {slot.defaultWidth}×{slot.defaultHeight}</span>
          <span>{slot.key}</span>
        </div>

        {TEXTURE_KEY_TO_ENEMY_KIND[slot.key] && (() => {
          const enemyKind = TEXTURE_KEY_TO_ENEMY_KIND[slot.key]!;
          const stats = getEnemyBaseStats(enemyKind, statsDraft);
          return (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11, color: '#94a3b8' }}>
                血量 (HP)
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={stats.hp}
                  onChange={(e) => updateEnemyStat(enemyKind, 'hp', Number(e.target.value))}
                  style={statInputStyle}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11, color: '#94a3b8' }}>
                傷害 (心)
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  value={stats.damage}
                  onChange={(e) => updateEnemyStat(enemyKind, 'damage', Number(e.target.value))}
                  style={statInputStyle}
                />
              </label>
            </div>
          );
        })()}

        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            onClick={() => {
              setActiveKey(slot.key);
              fileInputRef.current?.click();
            }}
            style={{ ...btnStyle, flex: 1, justifyContent: 'center' }}
          >
            <Upload size={13} /> 上傳
          </button>
          <button
            type="button"
            onClick={() => downloadDataUrl(`${slot.key}.png`, previewUrl)}
            style={btnStyle}
            title="下載 PNG"
          >
            <Download size={13} />
          </button>
          {isCustom && (
            <button
              type="button"
              onClick={() => handleResetOne(slot.key)}
              style={{ ...btnStyle, color: '#f87171', borderColor: '#7f1d1d' }}
              title="重設為 SFC 預設"
            >
              <RotateCcw size={13} />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2000,
        background: 'rgba(5, 8, 15, 0.85)',
        display: 'grid',
        placeItems: 'center',
        padding: 20,
        backdropFilter: 'blur(6px)',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 980,
          maxHeight: '88vh',
          background: '#0f172a',
          border: '1px solid #334155',
          borderRadius: 14,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 24px 60px rgba(0,0,0,0.65)',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 18px',
            borderBottom: '1px solid #1e293b',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ImageIcon size={20} color="#00f0ff" />
            <div>
              <h3 style={{ margin: 0, fontSize: 17, color: '#f8fafc' }}>
                貼圖管理（SFC《影子傳說》像素風）
              </h3>
              <div style={{ fontSize: 12, color: '#94a3b8' }}>
                未覆寫的槽位自動使用內建程序化像素貼圖；可下載預設圖修改後再上傳覆寫。
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" onClick={handleResetAll} style={btnStyle}>
              <RotateCcw size={14} /> 全部重設預設
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              style={{ ...btnStyle, background: '#00f0ff', color: '#090d16', border: 'none', fontWeight: 700 }}
            >
              <Save size={14} /> 儲存並套用
            </button>
            <button type="button" onClick={onClose} style={btnStyle} title="關閉">
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div
          style={{
            display: 'flex',
            gap: 6,
            padding: '10px 18px',
            background: '#0b1120',
            borderBottom: '1px solid #1e293b',
            overflowX: 'auto',
          }}
        >
          {TABS.map((tab) => {
            const tabSlots = TEXTURE_SLOTS.filter((s) => s.category === tab.key);
            const customCount = tabSlots.filter((s) => Boolean(draft[s.key])).length;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 14px',
                  borderRadius: 8,
                  border: isActive ? '1px solid #00f0ff' : '1px solid #1e293b',
                  background: isActive ? 'rgba(0, 240, 255, 0.16)' : '#111827',
                  color: isActive ? '#00f0ff' : '#cbd5e1',
                  fontSize: 13,
                  fontWeight: isActive ? 800 : 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                <span>{tab.label}</span>
                <span
                  style={{
                    fontSize: 11,
                    padding: '1px 6px',
                    borderRadius: 999,
                    background: customCount > 0 ? 'rgba(168, 85, 247, 0.32)' : 'rgba(15, 23, 42, 0.85)',
                    color: customCount > 0 ? '#e9d5ff' : '#64748b',
                  }}
                >
                  {customCount > 0 ? `${customCount}/${tabSlots.length}` : tabSlots.length}
                </span>
              </button>
            );
          })}
        </div>

        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          style={{ display: 'none' }}
          onChange={handleUploadChange}
        />

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 18 }}>
          {message && (
            <div
              style={{
                marginBottom: 14,
                padding: '8px 14px',
                borderRadius: 8,
                background: 'rgba(0, 240, 255, 0.12)',
                border: '1px solid #00f0ff',
                color: '#e0f2fe',
                fontSize: 12,
              }}
            >
              {message}
            </div>
          )}

          {(activeTab === 'enemy' || activeTab === 'boss') && (
            <div
              style={{
                marginBottom: 14,
                padding: '8px 14px',
                borderRadius: 8,
                background: 'rgba(15, 23, 42, 0.85)',
                border: '1px solid #334155',
                color: '#cbd5e1',
                fontSize: 12,
              }}
            >
              以下為 <strong style={{ color: '#facc15' }}>難度 1 基準值</strong>；實際進入關卡後會隨關卡難度（1~5）自動縮放：血量每階 +35%、傷害每階 +25%（四捨五入至 0.5 心）。
            </div>
          )}

          {activeTab === 'background' ? (
            BG_THEMES.map((theme) => {
              const themeSlots = currentSlots.filter(
                (s) => 'bgTheme' in s && s.bgTheme === theme.id,
              );
              return (
                <section key={theme.id} style={{ marginBottom: 22 }}>
                  <h4 style={{ margin: '0 0 10px', fontSize: 13, color: '#facc15', letterSpacing: '0.05em' }}>
                    {theme.label}
                    {theme.id === 'night_bamboo' && (
                      <span style={{ marginLeft: 8, fontSize: 11, color: '#94a3b8', fontWeight: 400 }}>
                        預設
                      </span>
                    )}
                  </h4>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
                      gap: 14,
                    }}
                  >
                    {themeSlots.map(renderSlotCard)}
                  </div>
                </section>
              );
            })
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns:
                  activeTab === 'boss'
                    ? 'repeat(auto-fill, minmax(260px, 1fr))'
                    : 'repeat(auto-fill, minmax(220px, 1fr))',
                gap: 14,
              }}
            >
              {currentSlots.map(renderSlotCard)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const btnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
  padding: '6px 10px',
  borderRadius: 7,
  border: '1px solid #334155',
  background: '#1e293b',
  color: '#e2e8f0',
  fontSize: 12,
  cursor: 'pointer',
};

const statInputStyle: React.CSSProperties = {
  background: '#0f172a',
  border: '1px solid #334155',
  color: '#f8fafc',
  borderRadius: 6,
  padding: '4px 6px',
  fontSize: 12,
  width: '100%',
  boxSizing: 'border-box',
};
