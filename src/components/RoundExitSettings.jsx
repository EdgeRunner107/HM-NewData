import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { ChevronDown } from 'lucide-react';
import { ROUND_EXIT_LOGIN_URL, ROUND_EXIT_SETTINGS_URL } from '../newDataConfig';
import { roundExitWarnings } from '../api/roundExit';

const HOURS = Array.from({ length: 12 }, (_, index) => index + 1);
const MINUTES = Array.from({ length: 60 }, (_, index) => String(index).padStart(2, '0'));

function TimeSelect({ label, value, onChange, children }) {
  return (
    <label className="select-box">
      <select aria-label={label} value={value} onChange={onChange}>{children}</select>
      <ChevronDown size={15} aria-hidden="true" />
    </label>
  );
}

export default function RoundExitSettings({
  team, season, round, onSavingChange, accessToken, onAccessTokenChange
}) {
  const [enabled, setEnabled] = useState(false);
  const [period, setPeriod] = useState('오후');
  const [hour, setHour] = useState(11);
  const [minute, setMinute] = useState('00');
  const [summary, setSummary] = useState(null);
  const [retry, setRetry] = useState(0);
  const [phase, setPhase] = useState('loading');
  const [message, setMessage] = useState(null);
  const [showLogin, setShowLogin] = useState(false);
  const activeRequest = useRef(null);

  function applySettings(settings) {
    if (typeof settings?.exit_enabled !== 'boolean') throw new Error('Invalid settings response');
    setSummary(settings);
    setEnabled(settings.exit_enabled);
    if (/^\d{2}:\d{2}/.test(settings.exit_time || '')) {
      const [savedHour, savedMinute] = settings.exit_time.split(':');
      setPeriod(Number(savedHour) < 12 ? '오전' : '오후');
      setHour(Number(savedHour) % 12 || 12);
      setMinute(savedMinute);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    activeRequest.current = { controller, saving: false };
    setPhase('loading');
    setMessage(null);
    axios.get(ROUND_EXIT_SETTINGS_URL, {
      params: { team, season, round }, signal: controller.signal
    }).then(({ data }) => {
      if (controller.signal.aborted) return;
      applySettings(data);
      setPhase('ready');
    }).catch(() => {
      if (controller.signal.aborted) return;
      setPhase('readError');
      setMessage({ type: 'error', text: '퇴근시간 설정을 불러오지 못했습니다. 다시 시도해주세요.' });
    });
    return () => activeRequest.current?.controller.abort();
  }, [team, season, round, retry]);

  async function save(event) {
    event.preventDefault();
    if (phase !== 'ready' || activeRequest.current?.saving) return;
    if (!accessToken && !showLogin) {
      setShowLogin(true);
      setMessage(null);
      return;
    }
    const loginForm = accessToken ? null : new FormData(event.currentTarget);
    const controller = new AbortController();
    const request = { controller, saving: true };
    activeRequest.current = request;
    setPhase('saving');
    setMessage(null);
    onSavingChange(true);
    const hour24 = hour % 12 + (period === '오후' ? 12 : 0);
    const exitTime = `${String(hour24).padStart(2, '0')}:${minute}:00`;
    const scope = { team, season, round };
    let saved = false;
    try {
      let token = accessToken;
      if (loginForm) {
        const { data } = await axios.post(ROUND_EXIT_LOGIN_URL, {
          email: loginForm.get('email'), password: loginForm.get('password')
        }, { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (typeof data?.access_token !== 'string' || !data.access_token) {
          throw new Error('Invalid login response');
        }
        token = data.access_token;
        onAccessTokenChange(token);
        setShowLogin(false);
      }
      await axios.put(ROUND_EXIT_SETTINGS_URL, {
        ...scope, exit_enabled: enabled, exit_time: enabled ? exitTime : null
      }, {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal
      });
      if (controller.signal.aborted) return;
      saved = true;
      const { data } = await axios.get(ROUND_EXIT_SETTINGS_URL, { params: scope, signal: controller.signal });
      if (controller.signal.aborted) return;
      applySettings(data);
      setMessage({ type: 'success', text: '퇴근시간 설정을 저장했습니다.' });
      setPhase('ready');
    } catch (error) {
      if (controller.signal.aborted) return;
      if (!saved && [401, 403].includes(error.response?.status)) {
        onAccessTokenChange(null);
        setShowLogin(true);
      }
      setPhase(saved ? 'readError' : 'ready');
      setMessage({
        type: 'error',
        text: saved ? '설정은 저장됐지만 다시 불러오지 못했습니다. 다시 시도해주세요.'
          : error.response?.data?.error || '퇴근시간 설정을 저장하지 못했습니다. 다시 시도해주세요.'
      });
    } finally {
      request.saving = false;
      if (!controller.signal.aborted) onSavingChange(false);
    }
  }

  return (
    <form className="round-exit-settings" onSubmit={save}>
      <fieldset disabled={phase !== 'ready'}>
        <div className="exit-toggle-row">
          <label htmlFor="round-exit-enabled">퇴근시간</label>
          <button id="round-exit-enabled" className="exit-toggle" type="button" role="switch"
            aria-checked={enabled} aria-label="퇴근시간" onClick={() => setEnabled(!enabled)} />
        </div>
        {enabled && (
          <>
            <div className="exit-time-controls">
              <TimeSelect label="오전/오후" value={period} onChange={event => setPeriod(event.target.value)}>
                <option>오전</option>
                <option>오후</option>
              </TimeSelect>
              <TimeSelect label="시" value={hour} onChange={event => setHour(Number(event.target.value))}>
                {HOURS.map(value => <option key={value} value={value}>{value}시</option>)}
              </TimeSelect>
              <TimeSelect label="분" value={minute} onChange={event => setMinute(event.target.value)}>
                {MINUTES.map(value => <option key={value} value={value}>{value}분</option>)}
              </TimeSelect>
            </div>
            <p className="exit-hint">
              {period === '오전' ? '익일 ' : ''}{period} {hour}시{minute === '00' ? '' : ` ${minute}분`}부터 회차 종료까지 퇴근전쟁으로 집계합니다.
            </p>
          </>
        )}
        {showLogin && !accessToken && (
          <div className="exit-login">
            <label>
              관리자 이메일
              <input name="email" type="email" autoComplete="username" required />
            </label>
            <label>
              비밀번호
              <input name="password" type="password" autoComplete="current-password" required />
            </label>
          </div>
        )}
        <div className="exit-save-controls">
          <button className="primary-button" type="submit">
            {phase === 'saving' ? '저장 중…' : showLogin && !accessToken ? '로그인 후 저장' : '설정 저장'}
          </button>
        </div>
      </fieldset>
      {phase === 'loading' && <p className="exit-hint" role="status">퇴근시간 설정을 불러오는 중…</p>}
      {message && <p className={`exit-message ${message.type}`} role="status">{message.text}</p>}
      {phase === 'readError' && (
        <button className="secondary-button exit-retry" type="button" onClick={() => setRetry(value => value + 1)}>
          다시 시도
        </button>
      )}
      {roundExitWarnings(summary).map(warning => <p className="exit-message warning" key={warning}>{warning}</p>)}
    </form>
  );
}
