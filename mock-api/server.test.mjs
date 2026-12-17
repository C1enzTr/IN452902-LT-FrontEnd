// Test contract của mock API EduHub — chạy: node --test
// Mỗi dòng của bảng contract (spec du-an-eduhub-web.html#contract) có ít nhất một test.
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from './server.mjs';

// UUID cố định trong db.json
const CLUB_TIN_HOC = '11111111-1111-4111-8111-000000000001';
const CLUB_TINH_NGUYEN = '11111111-1111-4111-8111-000000000002';
const EVENT_GIT = '22222222-2222-4222-8222-000000000001'; // còn nhiều chỗ
const EVENT_HACKATHON_FULL = '22222222-2222-4222-8222-000000000004'; // đã hết chỗ
const EVENT_IELTS = '22222222-2222-4222-8222-000000000011'; // còn nhiều chỗ
const EVENT_HIEN_MAU = '22222222-2222-4222-8222-000000000006'; // sv1 đã đăng ký
const REG_SV2_HACKATHON = '44444444-4444-4444-8444-000000000001'; // của sv2
const MISSING_ID = '99999999-9999-4999-8999-999999999999';

const ADMIN = ['admin@dthu.edu.vn', 'Admin@123'];
const SV1 = ['sv1@dthu.edu.vn', 'Member@123'];
const SV2 = ['sv2@dthu.edu.vn', 'Member@123'];

const UUID_RE = /^[0-9a-f-]{36}$/;

async function start(options = {}) {
  const srv = createServer({ quiet: true, ...options });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { srv, base: `http://127.0.0.1:${srv.address().port}` };
}

function client(base) {
  const call = (method, path, { token, body, headers = {} } = {}) =>
    fetch(`${base}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  const login = async ([email, password]) => {
    const r = await call('POST', '/api/auth/login', { body: { email, password } });
    assert.equal(r.status, 200, `login ${email}`);
    return (await r.json()).accessToken;
  };
  return { call, login };
}

function newEventBody(overrides = {}) {
  return {
    name: 'Sự kiện kiểm thử',
    description: 'Mô tả kiểm thử',
    clubId: CLUB_TIN_HOC,
    location: 'Phòng A1.101',
    startTime: '2026-12-01T01:00:00.000Z',
    capacity: 10,
    ...overrides,
  };
}

let srv, base, call, login, adminToken, sv1Token, sv2Token;

before(async () => {
  ({ srv, base } = await start());
  ({ call, login } = client(base));
  adminToken = await login(ADMIN);
  sv1Token = await login(SV1);
  sv2Token = await login(SV2);
});
after(() => srv.close());

describe('hệ thống', () => {
  test('GET /healthz → { status: "Healthy" }', async () => {
    const r = await call('GET', '/healthz');
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { status: 'Healthy' });
  });

  test('CORS preflight OPTIONS → 204 + header cho origin hợp lệ', async () => {
    const r = await call('OPTIONS', '/api/events', {
      headers: {
        origin: 'http://localhost:5173',
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type,authorization',
      },
    });
    assert.equal(r.status, 204);
    assert.equal(r.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    assert.equal(r.headers.get('access-control-allow-credentials'), 'true');
    assert.match(r.headers.get('access-control-allow-methods'), /POST/);
    assert.match(r.headers.get('access-control-allow-headers').toLowerCase(), /authorization/);
  });

  test('CORS không cấp header cho origin lạ', async () => {
    const r = await call('GET', '/api/clubs', { headers: { origin: 'http://evil.example' } });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('access-control-allow-origin'), null);
  });

  test('route không tồn tại → 404 ProblemDetails', async () => {
    const r = await call('GET', '/api/khong-co');
    assert.equal(r.status, 404);
    assert.match(r.headers.get('content-type'), /application\/problem\+json/);
    const b = await r.json();
    assert.equal(b.status, 404);
    assert.ok(b.title && b.type);
  });

  test('JSON hỏng → 400 ProblemDetails', async () => {
    const r = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{ hỏng',
    });
    assert.equal(r.status, 400);
    assert.equal((await r.json()).status, 400);
  });
});

describe('auth + members', () => {
  test('register → 201 MemberDto, không lộ mật khẩu', async () => {
    const r = await call('POST', '/api/auth/register', {
      body: { studentId: '0023419999', name: 'Sinh Viên Mới', email: 'moi@dthu.edu.vn', password: 'Matkhau@1' },
    });
    assert.equal(r.status, 201);
    const b = await r.json();
    assert.match(b.id, UUID_RE);
    assert.equal(b.role, 'Member');
    assert.equal(b.email, 'moi@dthu.edu.vn');
    assert.ok(!Number.isNaN(Date.parse(b.joinedAt)));
    assert.ok(!('password' in b) && !('passwordHash' in b));
    // tài khoản mới đăng nhập được
    assert.ok(await login(['moi@dthu.edu.vn', 'Matkhau@1']));
  });

  test('register trùng email (không phân biệt hoa thường) → 409', async () => {
    const r = await call('POST', '/api/auth/register', {
      body: { studentId: '0023418888', name: 'Trùng', email: 'SV1@dthu.edu.vn', password: 'Matkhau@1' },
    });
    assert.equal(r.status, 409);
  });

  test('register thiếu trường → 400 có errors', async () => {
    const r = await call('POST', '/api/auth/register', { body: { email: 'khong-hop-le', password: '1' } });
    assert.equal(r.status, 400);
    const b = await r.json();
    assert.ok(b.errors.name && b.errors.studentId && b.errors.email && b.errors.password);
  });

  test('login đúng → 200 { accessToken, tokenType } + cookie refreshToken httpOnly', async () => {
    const r = await call('POST', '/api/auth/login', { body: { email: SV1[0], password: SV1[1] } });
    assert.equal(r.status, 200);
    const b = await r.json();
    assert.equal(b.tokenType, 'Bearer');
    assert.equal(b.accessToken.split('.').length, 3);
    const cookie = r.headers.get('set-cookie');
    assert.match(cookie, /refreshToken=/);
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);
  });

  test('login sai mật khẩu → 401 ProblemDetails', async () => {
    const r = await call('POST', '/api/auth/login', { body: { email: SV1[0], password: 'sai' } });
    assert.equal(r.status, 401);
    assert.equal((await r.json()).status, 401);
  });

  test('refresh qua cookie → token mới; cookie cũ hết hiệu lực', async () => {
    const r1 = await call('POST', '/api/auth/login', { body: { email: SV1[0], password: SV1[1] } });
    const first = (await r1.json()).accessToken;
    const cookie = r1.headers.get('set-cookie').split(';')[0];
    const r2 = await call('POST', '/api/auth/refresh', { headers: { cookie } });
    assert.equal(r2.status, 200);
    const b = await r2.json();
    assert.equal(b.tokenType, 'Bearer');
    assert.notEqual(b.accessToken, first);
    assert.match(r2.headers.get('set-cookie'), /refreshToken=/);
    const me = await call('GET', '/api/members/me', { token: b.accessToken });
    assert.equal(me.status, 200);
    // refresh token xoay vòng: dùng lại cookie cũ → 401
    const r3 = await call('POST', '/api/auth/refresh', { headers: { cookie } });
    assert.equal(r3.status, 401);
  });

  test('refresh không cookie → 401', async () => {
    const r = await call('POST', '/api/auth/refresh');
    assert.equal(r.status, 401);
  });

  test('logout → 204, xoá cookie, refresh sau đó → 401', async () => {
    const r1 = await call('POST', '/api/auth/login', { body: { email: SV1[0], password: SV1[1] } });
    const cookie = r1.headers.get('set-cookie').split(';')[0];
    const r2 = await call('POST', '/api/auth/logout', { headers: { cookie } });
    assert.equal(r2.status, 204);
    assert.match(r2.headers.get('set-cookie'), /refreshToken=;.*Max-Age=0/i);
    const r3 = await call('POST', '/api/auth/refresh', { headers: { cookie } });
    assert.equal(r3.status, 401);
  });

  test('GET /api/members/me không token → 401', async () => {
    const r = await call('GET', '/api/members/me');
    assert.equal(r.status, 401);
    assert.equal((await r.json()).status, 401);
  });

  test('GET /api/members/me token giả → 401', async () => {
    const r = await call('GET', '/api/members/me', { token: 'a.b.c' });
    assert.equal(r.status, 401);
  });

  test('GET /api/members/me có token → MemberDto', async () => {
    const r = await call('GET', '/api/members/me', { token: sv1Token });
    assert.equal(r.status, 200);
    const b = await r.json();
    assert.equal(b.email, 'sv1@dthu.edu.vn');
    assert.equal(b.role, 'Member');
    assert.deepEqual(Object.keys(b).sort(), ['email', 'id', 'joinedAt', 'name', 'role', 'studentId']);
    const a = await (await call('GET', '/api/members/me', { token: adminToken })).json();
    assert.equal(a.role, 'Admin');
  });
});

describe('clubs', () => {
  test('GET /api/clubs → ClubDto[] gồm 6 CLB seed, không phân trang', async () => {
    const r = await call('GET', '/api/clubs');
    assert.equal(r.status, 200);
    const b = await r.json();
    assert.ok(Array.isArray(b));
    assert.ok(b.length >= 6);
    const tinHoc = b.find((c) => c.id === CLUB_TIN_HOC);
    assert.equal(tinHoc.name, 'CLB Tin học');
    assert.deepEqual(Object.keys(tinHoc).sort(), ['createdAt', 'description', 'id', 'name', 'presidentId']);
  });

  test('GET /api/clubs/{id} → ClubDto; id lạ → 404', async () => {
    const r = await call('GET', `/api/clubs/${CLUB_TIN_HOC}`);
    assert.equal(r.status, 200);
    assert.equal((await r.json()).id, CLUB_TIN_HOC);
    const r404 = await call('GET', `/api/clubs/${MISSING_ID}`);
    assert.equal(r404.status, 404);
    assert.equal((await r404.json()).status, 404);
  });

  test('Admin CRUD CLB: POST 201 → PUT 204 → DELETE 204', async () => {
    const r1 = await call('POST', '/api/clubs', { token: adminToken, body: { name: 'CLB Cờ vua', description: 'Cờ vua và cờ tướng' } });
    assert.equal(r1.status, 201);
    const club = await r1.json();
    assert.match(club.id, UUID_RE);
    assert.equal(club.presidentId, null);
    assert.match(r1.headers.get('location'), new RegExp(`/api/clubs/${club.id}$`));

    const r2 = await call('PUT', `/api/clubs/${club.id}`, { token: adminToken, body: { name: 'CLB Cờ', description: 'Đã sửa' } });
    assert.equal(r2.status, 204);
    const got = await (await call('GET', `/api/clubs/${club.id}`)).json();
    assert.equal(got.name, 'CLB Cờ');

    const r3 = await call('DELETE', `/api/clubs/${club.id}`, { token: adminToken });
    assert.equal(r3.status, 204);
    assert.equal((await call('GET', `/api/clubs/${club.id}`)).status, 404);
  });

  test('POST /api/clubs thiếu tên → 400 có errors.name', async () => {
    const r = await call('POST', '/api/clubs', { token: adminToken, body: { name: '  ', description: 'x' } });
    assert.equal(r.status, 400);
    assert.ok((await r.json()).errors.name);
  });

  test('Member ghi CLB → 403; khách → 401', async () => {
    const body = { name: 'CLB lạ', description: '' };
    assert.equal((await call('POST', '/api/clubs', { token: sv1Token, body })).status, 403);
    assert.equal((await call('PUT', `/api/clubs/${CLUB_TIN_HOC}`, { token: sv1Token, body })).status, 403);
    assert.equal((await call('DELETE', `/api/clubs/${CLUB_TIN_HOC}`, { token: sv1Token })).status, 403);
    assert.equal((await call('POST', '/api/clubs', { body })).status, 401);
  });

  test('DELETE CLB còn sự kiện → 409', async () => {
    const r = await call('DELETE', `/api/clubs/${CLUB_TINH_NGUYEN}`, { token: adminToken });
    assert.equal(r.status, 409);
  });
});

describe('events', () => {
  test('GET /api/events trả Paged', async () => {
    const r = await call('GET', '/api/events?page=1&pageSize=5');
    assert.equal(r.status, 200);
    const b = await r.json();
    assert.equal(b.items.length, 5);
    assert.equal(b.page, 1);
    assert.equal(b.pageSize, 5);
    assert.ok(b.totalCount >= 24);
    assert.match(b.items[0].id, UUID_RE);
    assert.ok('registeredCount' in b.items[0]);
    assert.deepEqual(Object.keys(b.items[0]).sort(), [
      'capacity', 'clubId', 'createdAt', 'description', 'id', 'location', 'name', 'registeredCount', 'startTime',
    ]);
  });

  test('mặc định pageSize = 10, sắp theo startTime tăng dần', async () => {
    const b = await (await call('GET', '/api/events')).json();
    assert.equal(b.pageSize, 10);
    assert.equal(b.items.length, 10);
    const times = b.items.map((e) => Date.parse(e.startTime));
    assert.deepEqual(times, [...times].sort((x, y) => x - y));
  });

  test('trang cuối trả phần còn lại', async () => {
    const b = await (await call('GET', '/api/events?page=3&pageSize=10')).json();
    assert.equal(b.items.length, b.totalCount - 20);
  });

  test('lọc clubId', async () => {
    const b = await (await call('GET', `/api/events?clubId=${CLUB_TIN_HOC}&pageSize=100`)).json();
    assert.ok(b.totalCount >= 4);
    assert.ok(b.items.every((e) => e.clubId === CLUB_TIN_HOC));
  });

  test('lọc from/to (bao gồm hai đầu)', async () => {
    const from = '2026-11-01T00:00:00Z';
    const to = '2026-11-30T23:59:59Z';
    const b = await (await call('GET', `/api/events?from=${from}&to=${to}&pageSize=100`)).json();
    assert.ok(b.totalCount > 0 && b.totalCount < 24);
    for (const e of b.items) {
      const t = Date.parse(e.startTime);
      assert.ok(t >= Date.parse(from) && t <= Date.parse(to));
    }
  });

  test('tìm q không phân biệt hoa thường và dấu', async () => {
    const b1 = await (await call('GET', '/api/events?q=HACKATHON')).json();
    assert.equal(b1.totalCount, 1);
    assert.equal(b1.items[0].id, EVENT_HACKATHON_FULL);
    const b2 = await (await call('GET', `/api/events?q=${encodeURIComponent('hien mau')}`)).json();
    assert.ok(b2.items.some((e) => e.id === EVENT_HIEN_MAU));
  });

  test('tham số query sai → 400', async () => {
    assert.equal((await call('GET', '/api/events?page=0')).status, 400);
    assert.equal((await call('GET', '/api/events?from=khong-phai-ngay')).status, 400);
  });

  test('seed có sự kiện đã hết chỗ và gần hết chỗ', async () => {
    const b = await (await call('GET', '/api/events?pageSize=100')).json();
    const full = b.items.filter((e) => e.registeredCount >= e.capacity);
    const nearlyFull = b.items.filter((e) => e.registeredCount < e.capacity && e.capacity - e.registeredCount <= 2);
    assert.ok(full.length >= 2, 'ít nhất 2 sự kiện hết chỗ');
    assert.ok(nearlyFull.length >= 2, 'ít nhất 2 sự kiện gần hết chỗ');
  });

  test('GET /api/events/{id} → EventDto; id lạ → 404 ProblemDetails', async () => {
    const r = await call('GET', `/api/events/${EVENT_GIT}`);
    assert.equal(r.status, 200);
    assert.equal((await r.json()).id, EVENT_GIT);
    const r404 = await call('GET', `/api/events/${MISSING_ID}`);
    assert.equal(r404.status, 404);
    assert.match(r404.headers.get('content-type'), /problem\+json/);
    const p = await r404.json();
    assert.equal(p.status, 404);
    assert.ok(p.title);
  });

  test('Member gọi POST /api/events → 403', async () => {
    const r = await call('POST', '/api/events', { token: sv1Token, body: newEventBody() });
    assert.equal(r.status, 403);
  });

  test('Admin tạo sự kiện → 201 EventDto với registeredCount = 0', async () => {
    const r = await call('POST', '/api/events', { token: adminToken, body: newEventBody() });
    assert.equal(r.status, 201);
    const e = await r.json();
    assert.match(e.id, UUID_RE);
    assert.equal(e.registeredCount, 0);
    assert.equal(e.startTime, '2026-12-01T01:00:00.000Z');
    assert.match(r.headers.get('location'), new RegExp(`/api/events/${e.id}$`));
  });

  test('tạo sự kiện sai dữ liệu → 400 có errors.name, capacity, clubId, startTime', async () => {
    const r = await call('POST', '/api/events', {
      token: adminToken,
      body: newEventBody({ name: '', capacity: 0, clubId: MISSING_ID, startTime: 'hôm nay' }),
    });
    assert.equal(r.status, 400);
    const b = await r.json();
    assert.equal(b.status, 400);
    for (const f of ['name', 'capacity', 'clubId', 'startTime']) {
      assert.ok(Array.isArray(b.errors[f]) && b.errors[f].length > 0, `errors.${f}`);
    }
  });

  test('PUT sự kiện → 204, bỏ qua clubId nếu gửi', async () => {
    const created = await (await call('POST', '/api/events', { token: adminToken, body: newEventBody() })).json();
    const r = await call('PUT', `/api/events/${created.id}`, {
      token: adminToken,
      body: newEventBody({ name: 'Đã đổi tên', capacity: 20, clubId: CLUB_TINH_NGUYEN }),
    });
    assert.equal(r.status, 204);
    const e = await (await call('GET', `/api/events/${created.id}`)).json();
    assert.equal(e.name, 'Đã đổi tên');
    assert.equal(e.capacity, 20);
    assert.equal(e.clubId, CLUB_TIN_HOC);
  });

  test('PUT sự kiện không tồn tại → 404; Member → 403', async () => {
    assert.equal((await call('PUT', `/api/events/${MISSING_ID}`, { token: adminToken, body: newEventBody() })).status, 404);
    assert.equal((await call('PUT', `/api/events/${EVENT_GIT}`, { token: sv1Token, body: newEventBody() })).status, 403);
  });

  test('DELETE sự kiện → 204 rồi GET → 404', async () => {
    const created = await (await call('POST', '/api/events', { token: adminToken, body: newEventBody() })).json();
    assert.equal((await call('DELETE', `/api/events/${created.id}`, { token: adminToken })).status, 204);
    assert.equal((await call('GET', `/api/events/${created.id}`)).status, 404);
  });
});

describe('registrations + checkins', () => {
  test('đăng ký sự kiện → 201 RegistrationDto; lần 2 → 409', async () => {
    const before = await (await call('GET', `/api/events/${EVENT_GIT}`)).json();
    const r1 = await call('POST', '/api/registrations', { token: sv2Token, body: { eventId: EVENT_GIT } });
    assert.equal(r1.status, 201);
    const reg = await r1.json();
    assert.match(reg.id, UUID_RE);
    assert.equal(reg.eventId, EVENT_GIT);
    assert.equal(reg.status, 'Pending');
    assert.equal(reg.checkedInAt, null);
    assert.ok(!('qrToken' in reg));
    const after = await (await call('GET', `/api/events/${EVENT_GIT}`)).json();
    assert.equal(after.registeredCount, before.registeredCount + 1);

    const r2 = await call('POST', '/api/registrations', { token: sv2Token, body: { eventId: EVENT_GIT } });
    assert.equal(r2.status, 409);
  });

  test('đăng ký không token → 401; eventId lạ → 404; thiếu eventId → 400', async () => {
    assert.equal((await call('POST', '/api/registrations', { body: { eventId: EVENT_GIT } })).status, 401);
    assert.equal((await call('POST', '/api/registrations', { token: sv1Token, body: { eventId: MISSING_ID } })).status, 404);
    const r = await call('POST', '/api/registrations', { token: sv1Token, body: {} });
    assert.equal(r.status, 400);
    assert.ok((await r.json()).errors.eventId);
  });

  test('sự kiện hết chỗ → 409', async () => {
    const r = await call('POST', '/api/registrations', { token: sv1Token, body: { eventId: EVENT_HACKATHON_FULL } });
    assert.equal(r.status, 409);
    assert.match((await r.json()).detail, /hết chỗ/);
  });

  test('GET /api/registrations/me → RegistrationDto[] kèm event', async () => {
    const r = await call('GET', '/api/registrations/me', { token: sv1Token });
    assert.equal(r.status, 200);
    const list = await r.json();
    assert.ok(list.length >= 3);
    const me = await (await call('GET', '/api/members/me', { token: sv1Token })).json();
    for (const reg of list) {
      assert.equal(reg.memberId, me.id);
      assert.equal(reg.event.id, reg.eventId);
      assert.ok('registeredCount' in reg.event);
    }
    assert.ok(list.some((x) => x.eventId === EVENT_HIEN_MAU));
    assert.equal((await call('GET', '/api/registrations/me')).status, 401);
  });

  test('GET /api/registrations/event/{id} (Admin) → kèm member; Member → 403', async () => {
    const r = await call('GET', `/api/registrations/event/${EVENT_HACKATHON_FULL}`, { token: adminToken });
    assert.equal(r.status, 200);
    const list = await r.json();
    assert.ok(list.length >= 5);
    for (const reg of list) {
      assert.equal(reg.eventId, EVENT_HACKATHON_FULL);
      assert.equal(reg.member.id, reg.memberId);
      assert.ok(!('password' in reg.member) && !('passwordHash' in reg.member));
    }
    assert.equal((await call('GET', `/api/registrations/event/${EVENT_HACKATHON_FULL}`, { token: sv1Token })).status, 403);
    assert.equal((await call('GET', `/api/registrations/event/${MISSING_ID}`, { token: adminToken })).status, 404);
  });

  test('huỷ đăng ký của người khác → 403', async () => {
    const r = await call('DELETE', `/api/registrations/${REG_SV2_HACKATHON}`, { token: sv1Token });
    assert.equal(r.status, 403);
  });

  test('chủ đăng ký huỷ → 204, status Cancelled, giải phóng chỗ, đăng ký lại được', async () => {
    const reg = await (await call('POST', '/api/registrations', { token: sv1Token, body: { eventId: EVENT_IELTS } })).json();
    const before = (await (await call('GET', `/api/events/${EVENT_IELTS}`)).json()).registeredCount;
    assert.equal((await call('DELETE', `/api/registrations/${reg.id}`, { token: sv1Token })).status, 204);
    const afterCount = (await (await call('GET', `/api/events/${EVENT_IELTS}`)).json()).registeredCount;
    assert.equal(afterCount, before - 1);
    const mine = await (await call('GET', '/api/registrations/me', { token: sv1Token })).json();
    assert.equal(mine.find((x) => x.id === reg.id).status, 'Cancelled');
    const again = await call('POST', '/api/registrations', { token: sv1Token, body: { eventId: EVENT_IELTS } });
    assert.equal(again.status, 201);
    assert.equal((await again.json()).status, 'Pending');
    assert.equal((await call('DELETE', `/api/registrations/${MISSING_ID}`, { token: sv1Token })).status, 404);
  });

  test('Admin confirm → 204, status Confirmed; Member confirm → 403', async () => {
    const reg = await (await call('POST', '/api/registrations', { token: sv2Token, body: { eventId: EVENT_IELTS } })).json();
    assert.equal((await call('POST', `/api/registrations/${reg.id}/confirm`, { token: sv1Token })).status, 403);
    assert.equal((await call('POST', `/api/registrations/${reg.id}/confirm`, { token: adminToken })).status, 204);
    const list = await (await call('GET', `/api/registrations/event/${EVENT_IELTS}`, { token: adminToken })).json();
    assert.equal(list.find((x) => x.id === reg.id).status, 'Confirmed');
    assert.equal((await call('POST', `/api/registrations/${MISSING_ID}/confirm`, { token: adminToken })).status, 404);
  });

  test('checkin → qrToken; verify → checkedInAt; verify lần 2 → 409', async () => {
    const reg = await (await call('POST', '/api/registrations', { token: sv1Token, body: { eventId: EVENT_GIT } })).json();
    // người khác không lấy được mã
    assert.equal((await call('POST', `/api/checkins/${reg.id}`, { token: sv2Token })).status, 403);
    const r1 = await call('POST', `/api/checkins/${reg.id}`, { token: sv1Token });
    assert.equal(r1.status, 200);
    const { qrToken } = await r1.json();
    assert.match(qrToken, /^[0-9a-f]{32}$/);
    // gọi lại trả cùng mã
    assert.equal((await (await call('POST', `/api/checkins/${reg.id}`, { token: sv1Token })).json()).qrToken, qrToken);

    assert.equal((await call('POST', `/api/checkins/verify/${qrToken}`, { token: sv1Token })).status, 403);
    const r2 = await call('POST', `/api/checkins/verify/${qrToken}`, { token: adminToken });
    assert.equal(r2.status, 200);
    const v = await r2.json();
    assert.equal(v.registrationId, reg.id);
    assert.ok(!Number.isNaN(Date.parse(v.checkedInAt)));
    const mine = await (await call('GET', '/api/registrations/me', { token: sv1Token })).json();
    assert.equal(mine.find((x) => x.id === reg.id).checkedInAt, v.checkedInAt);

    assert.equal((await call('POST', `/api/checkins/verify/${qrToken}`, { token: adminToken })).status, 409);
  });

  test('verify qrToken không tồn tại → 404', async () => {
    const r = await call('POST', '/api/checkins/verify/00000000000000000000000000000000', { token: adminToken });
    assert.equal(r.status, 404);
  });
});

describe('cờ dòng lệnh', () => {
  test('--public chặn Admin seed thao tác ghi → 403; đọc và Member vẫn được', async () => {
    const pub = await start({ public: true });
    try {
      const c = client(pub.base);
      const admin = await c.login(ADMIN);
      const r = await c.call('POST', '/api/clubs', { token: admin, body: { name: 'X', description: '' } });
      assert.equal(r.status, 403);
      assert.match((await r.json()).detail, /--public/);
      assert.equal((await c.call('DELETE', `/api/events/${EVENT_GIT}`, { token: admin })).status, 403);
      assert.equal((await c.call('GET', `/api/registrations/event/${EVENT_GIT}`, { token: admin })).status, 200);
      const sv = await c.login(SV2);
      assert.equal((await c.call('POST', '/api/registrations', { token: sv, body: { eventId: EVENT_GIT } })).status, 201);
      // cookie khác site cần SameSite=None; Secure
      const lr = await c.call('POST', '/api/auth/login', { body: { email: SV1[0], password: SV1[1] } });
      assert.match(lr.headers.get('set-cookie'), /SameSite=None/i);
      assert.match(lr.headers.get('set-cookie'), /Secure/i);
    } finally {
      pub.srv.close();
    }
  });

  test('--public cho phép origin *.github.io và *.vercel.app, chặn origin lạ', async () => {
    const pub = await start({ public: true });
    try {
      const pre = (origin) => fetch(`${pub.base}/api/events`, { method: 'OPTIONS', headers: { origin, 'access-control-request-method': 'GET' } });
      assert.equal((await pre('https://sv-dthu.github.io')).headers.get('access-control-allow-origin'), 'https://sv-dthu.github.io');
      assert.equal((await pre('https://eduhub-web-nhom1.vercel.app')).headers.get('access-control-allow-origin'), 'https://eduhub-web-nhom1.vercel.app');
      assert.equal((await pre('https://evil.example.com')).headers.get('access-control-allow-origin'), null);
      assert.equal((await pre('http://sv-dthu.github.io')).headers.get('access-control-allow-origin'), null);
    } finally {
      pub.srv.close();
    }
  });

  test('--public tắt fail-rate', async () => {
    const pub = await start({ public: true, failRate: 1 });
    try {
      assert.equal((await fetch(`${pub.base}/api/clubs`)).status, 200);
    } finally {
      pub.srv.close();
    }
  });

  test('--fail-rate=1 → 503 ProblemDetails (healthz vẫn 200)', async () => {
    const s = await start({ failRate: 1 });
    try {
      const r = await fetch(`${s.base}/api/clubs`);
      assert.equal(r.status, 503);
      assert.equal((await r.json()).status, 503);
      assert.equal((await fetch(`${s.base}/healthz`)).status, 200);
    } finally {
      s.srv.close();
    }
  });

  test('--delay làm chậm phản hồi', async () => {
    const s = await start({ delay: 150 });
    try {
      const t0 = performance.now();
      await fetch(`${s.base}/api/clubs`);
      assert.ok(performance.now() - t0 >= 140);
    } finally {
      s.srv.close();
    }
  });

  test('mỗi server có dữ liệu riêng (khởi động lại là reset)', async () => {
    const s = await start();
    try {
      const b = await (await fetch(`${s.base}/api/events?pageSize=100`)).json();
      assert.equal(b.totalCount, 24);
    } finally {
      s.srv.close();
    }
  });
});
