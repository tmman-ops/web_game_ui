import { useCallback, useEffect, useState } from 'react';
import { api, type CountryRelation, type World } from '../api';
import { useI18n } from '../i18n';

const STANCE_LABELS: Record<CountryRelation['stance'], { en: string; zh: string }> = {
  WAR: { en: 'WAR', zh: '交戰' },
  HOSTILE: { en: 'HOSTILE', zh: '敵對' },
  NEUTRAL: { en: 'NEUTRAL', zh: '中立' },
  FRIENDLY: { en: 'FRIENDLY', zh: '友好' },
};

const pairKey = (r: CountryRelation) => `${r.countryA}:${r.countryB}`;

export function CountryRelationsPanel({ world }: { world: World | null }) {
  const { locale, countryName } = useI18n();
  const say = (en: string, zh: string) => (locale === 'en' ? en : zh);
  const [relations, setRelations] = useState<CountryRelation[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await api.adminRelations();
      setRelations(data.relations);
      setError('');
    } catch (e) {
      setError(String(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const labelFor = (id: string) => {
    const c = world?.countries.find((item) => item.id === id);
    return c ? countryName(c) : id;
  };

  async function save(rel: CountryRelation) {
    const key = pairKey(rel);
    const raw = drafts[key] ?? String(rel.score);
    const parsed = Number(raw);
    if (!Number.isInteger(parsed) || parsed < -100 || parsed > 100) {
      setError(say('Score must be an integer between -100 and 100.', '評分必須是 -100 至 100 的整數。'));
      return;
    }
    setBusyKey(key);
    setError('');
    setMessage('');
    try {
      const updated = await api.updateAdminRelation(rel.countryA, rel.countryB, parsed);
      setRelations((prev) => prev.map((r) => (pairKey(r) === key ? updated : r)));
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      setMessage(
        say(
          `Updated ${labelFor(rel.countryA)} ↔ ${labelFor(rel.countryB)} to ${updated.score} (${updated.stance}).`,
          `已更新 ${labelFor(rel.countryA)} ↔ ${labelFor(rel.countryB)} 為 ${updated.score}（${STANCE_LABELS[updated.stance].zh}）。`,
        ),
      );
    } catch (e) {
      setError(String(e));
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <section className="admin-section" aria-label={say('Country relationships', '國家關係')}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <h2 className="admin-section__title">{say('Country relationships (Admin only)', '國家關係（僅管理員可見）')}</h2>
        <button type="button" className="btn btn--small btn--ghost" onClick={() => void load()} disabled={busyKey !== null}>
          {say('Refresh', '重新整理')}
        </button>
      </div>
      <p className="hint">
        {say(
          'Scores range from -100 to +100. Battles subtract 15; capturing a city subtracts an extra 25. Stances: WAR (≤ -60), HOSTILE (-59..-20), NEUTRAL (-19..+19), FRIENDLY (≥ +20).',
          '評分範圍為 -100 至 +100。每次國家交戰 -15，佔領城池再 -25。狀態：交戰（≤ -60）、敵對（-59..-20）、中立（-19..+19）、友好（≥ +20）。',
        )}
      </p>
      {error && <p role="alert" className="error-block">{error}</p>}
      {message && <p role="status" className="feedback feedback--ok">{message}</p>}
      <div className="alliance-table">
        <table>
          <thead>
            <tr>
              <th>{say('Countries', '國家')}</th>
              <th>{say('Stance', '狀態')}</th>
              <th>{say('Score (-100 to 100)', '關係評分（-100 至 100）')}</th>
              <th>{say('Updated', '最後更新')}</th>
              <th>{say('Action', '操作')}</th>
            </tr>
          </thead>
          <tbody>
            {relations.map((rel) => {
              const key = pairKey(rel);
              const draft = drafts[key] ?? String(rel.score);
              const stanceInfo = STANCE_LABELS[rel.stance];
              return (
                <tr key={key}>
                  <th>
                    {labelFor(rel.countryA)} ↔ {labelFor(rel.countryB)}
                  </th>
                  <td>
                    <span className={`alpha-pill alliance-status alliance-status--${rel.stance.toLowerCase()}`}>
                      {locale === 'en' ? stanceInfo.en : stanceInfo.zh}
                    </span>
                  </td>
                  <td>
                    <input
                      className="input num"
                      type="number"
                      min={-100}
                      max={100}
                      step={1}
                      style={{ width: 96 }}
                      value={draft}
                      aria-label={`${labelFor(rel.countryA)} ${labelFor(rel.countryB)}`}
                      onChange={(e) => setDrafts((prev) => ({ ...prev, [key]: e.target.value }))}
                    />
                  </td>
                  <td>
                    {rel.updatedAt ? new Date(rel.updatedAt).toLocaleString(locale === 'en' ? 'en-US' : 'zh-TW') : '—'}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn--small"
                      disabled={busyKey === key || draft.trim() === '' || Number(draft) === rel.score}
                      onClick={() => void save(rel)}
                    >
                      {busyKey === key ? say('Saving…', '儲存中…') : say('Save', '儲存')}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
