// 박대기 SQLite 조회 도구 (읽기 전용 — 서버 실행 중에도 안전)
//   npm run db                      테이블별 행 수 + 준비된 보고서 목록
//   npm run db -- status            준비된 보고서 실행 (아래 REPORTS)
//   npm run db -- "SELECT ..."      SQL 직접 실행
// DB 파일: 환경 변수 DB_FILE 또는 server-data/parkdaegi.db
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(root, process.env.DB_FILE ?? 'server-data/parkdaegi.db');
if (!existsSync(file)) {
  console.error(`DB 파일이 없습니다: ${file}\n먼저 서버를 한 번 실행하세요 (npm run dev 또는 npm start).`);
  process.exit(1);
}
const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
const db = new DatabaseSync(file, { readOnly: true });

const time = (col) => `strftime('%m-%d %H:%M', ${col} / 1000, 'unixepoch', 'localtime')`;
const REPORTS = {
  status: ['요청 상태별 건수', `SELECT status AS 상태, COUNT(*) AS 건수 FROM queue_requests GROUP BY status ORDER BY 건수 DESC`],
  requests: [
    '최근 요청 20건 (매장·고객·대행자·결제)',
    `SELECT r.no AS 번호, s.name AS 매장, c.nickname AS 고객, a.nickname AS 대행자, r.status AS 상태, p.payment_status AS 결제,
            r.total AS 결제액, ${time('r.created_at')} AS 생성
       FROM queue_requests r JOIN stores s USING (store_id) JOIN users c ON c.user_id = r.customer_id
       LEFT JOIN matches m USING (request_id) LEFT JOIN users a ON a.user_id = m.agent_id
       LEFT JOIN payments p USING (request_id)
      ORDER BY r.created_at DESC LIMIT 20`,
  ],
  timing: [
    '단계별 소요 시간 (분) — 요청→수락, 도착→READY, READY→완료',
    `WITH t AS (
       SELECT request_id,
              MIN(CASE WHEN status = 'REQUESTED' THEN timestamp END) AS req,
              MIN(CASE WHEN status = 'MATCHED'   THEN timestamp END) AS mat,
              MIN(CASE WHEN status = 'WAITING'   THEN timestamp END) AS wai,
              MIN(CASE WHEN status = 'READY'     THEN timestamp END) AS rdy,
              MIN(CASE WHEN status = 'COMPLETED' THEN timestamp END) AS cmp
         FROM status_logs GROUP BY request_id)
     SELECT r.no AS 번호, r.status AS 상태,
            ROUND((mat - req) / 60000.0, 1) AS 요청_수락,
            ROUND((rdy - wai) / 60000.0, 1) AS 도착_READY,
            ROUND((cmp - rdy) / 60000.0, 1) AS READY_완료
       FROM t JOIN queue_requests r USING (request_id)
      ORDER BY r.created_at DESC LIMIT 30`,
  ],
  users: [
    '사용자 (가입자 포함) · 요청/수행 건수',
    `SELECT u.nickname AS 이름, u.role AS 역할, u.contact AS 아이디, u.status AS 상태,
            CASE WHEN c.user_id IS NULL THEN '' ELSE '✓' END AS 비밀번호,
            (SELECT COUNT(*) FROM queue_requests r WHERE r.customer_id = u.user_id) AS 요청,
            (SELECT COUNT(*) FROM matches m WHERE m.agent_id = u.user_id) AS 수행
       FROM users u LEFT JOIN credentials c USING (user_id) ORDER BY u.role, u.nickname`,
  ],
  reviews: [
    '후기·신고',
    `SELECT 'review' AS 종류, r.no AS 번호, a.nickname AS 대상, v.rating AS 별점, v.tags AS 내용 FROM reviews v JOIN queue_requests r USING (request_id) JOIN users a ON a.user_id = v.target_id
     UNION ALL
     SELECT COALESCE(p.kind, 'report'), r.no, a.nickname, NULL, p.reason FROM reports p JOIN queue_requests r USING (request_id) LEFT JOIN users a ON a.user_id = p.target_id`,
  ],
  log: [
    '최근 상태 기록 30건 (StatusLog)',
    `SELECT r.no AS 번호, l.status AS 상태, l.actor AS 주체, l.note AS 내용, ${time('l.timestamp')} AS 시각
       FROM status_logs l JOIN queue_requests r USING (request_id) ORDER BY l.timestamp DESC LIMIT 30`,
  ],
};

const arg = process.argv.slice(2).join(' ').trim();
const show = (title, sql) => {
  if (title) console.log(`\n■ ${title}`);
  const rows = db.prepare(sql).all();
  if (!rows.length) console.log('  (결과 없음)');
  else console.table(rows.map((r) => ({ ...r })));
};

try {
  if (!arg) {
    console.log(`DB: ${file}`);
    const tables = db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`).all();
    console.table(Object.fromEntries(tables.map(({ name }) => [name, { 행: db.prepare(`SELECT COUNT(*) n FROM "${name}"`).get().n }])));
    console.log('준비된 보고서:  npm run db -- <이름>');
    for (const [k, [t]] of Object.entries(REPORTS)) console.log(`  ${k.padEnd(9)} ${t}`);
    console.log('SQL 직접 실행: npm run db -- "SELECT * FROM queue_requests LIMIT 5"');
  } else if (REPORTS[arg]) {
    show(...REPORTS[arg]);
  } else {
    show('', arg);
  }
} catch (e) {
  console.error(`오류: ${e.message}`);
  process.exitCode = 1;
} finally {
  db.close();
}
