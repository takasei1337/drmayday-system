const { mock } = require('node:test');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'mayday_test_secret_key_2026';

function createMockRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    setHeader(k, v) {
      this.headers[k] = v;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    send(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

function createMockNext() {
  const calls = [];
  const next = (err) => {
    calls.push(err || null);
  };
  next.calls = calls;
  return next;
}

function createMockClient(queryHandler) {
  return {
    query: mock.fn(queryHandler || (async () => ({ rows: [], rowCount: 0 }))),
    release: mock.fn(() => {}),
  };
}

const activeStubs = [];

function stubProp(target, prop, replacement) {
  const hadOwn = Object.prototype.hasOwnProperty.call(target, prop);
  const original = target[prop];
  target[prop] = replacement;
  activeStubs.push(() => {
    if (hadOwn) {
      target[prop] = original;
    } else {
      delete target[prop];
    }
  });
  return replacement;
}

function restoreAllStubs() {
  while (activeStubs.length > 0) {
    const restore = activeStubs.pop();
    restore();
  }
  mock.restoreAll();
}

module.exports = {
  createMockRes,
  createMockNext,
  createMockClient,
  stubProp,
  restoreAllStubs,
};
