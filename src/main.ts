import { APP_NAME } from './config';

const app = document.querySelector<HTMLDivElement>('#app');
if (app) {
  app.textContent = `${APP_NAME}（バージョン ${__APP_VERSION__}）`;
}
