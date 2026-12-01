import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { restoreSession } from './data/session';
import { getConfig, initStore } from './data/store';
import './styles/global.css';

// 서버(또는 localStorage) 확인 → 저장된 로그인 복원 → 화면 그리기
(async () => {
  const mode = await initStore();
  await restoreSession();
  const label = mode === 'server' ? `서버 (${getConfig().demoMode ? '시연 모드' : '사용자 테스트 모드'})` : 'localStorage (이 브라우저만)';
  console.info(`[박대기] 저장소 모드: ${label}`);
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
})();
