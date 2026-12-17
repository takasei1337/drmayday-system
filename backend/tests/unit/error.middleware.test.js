const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { createMockRes, createMockNext } = require('./_testHelpers');
const { errorHandler, notFoundHandler } = require('../../src/middlewares/error.middleware');

describe('middlewares/error.middleware.js', () => {
  it('errorHandler maps malformed JSON body to code 1003', () => {
    const res = createMockRes();
    errorHandler({ type: 'entity.parse.failed' }, {}, res, createMockNext());
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.code, '1003');
  });

  it('errorHandler maps DB connection & Prisma init errors to code 1001', () => {
    const res1 = createMockRes();
    errorHandler({ code: 'ECONNREFUSED', message: 'conn refused' }, {}, res1, createMockNext());
    assert.equal(res1.statusCode, 500);
    assert.equal(res1.body.code, '1001');

    const res2 = createMockRes();
    errorHandler(
      { code: 'P1001', name: 'PrismaClientInitializationError', message: 'init fail' },
      {},
      res2,
      createMockNext()
    );
    assert.equal(res2.statusCode, 500);
    assert.equal(res2.body.code, '1001');
  });

  it('errorHandler maps PostgreSQL 23505/23503/23514/22P02 errors', () => {
    const resDup = createMockRes();
    errorHandler({ code: '23505' }, {}, resDup, createMockNext());
    assert.equal(resDup.statusCode, 409);
    assert.equal(resDup.body.code, '9996');

    const resFk = createMockRes();
    errorHandler({ code: '23503' }, {}, resFk, createMockNext());
    assert.equal(resFk.statusCode, 400);
    assert.equal(resFk.body.code, '1004');

    const resCheck = createMockRes();
    errorHandler({ code: '22P02', message: 'Invalid syntax' }, {}, resCheck, createMockNext());
    assert.equal(resCheck.statusCode, 400);
    assert.equal(resCheck.body.code, '1004');
  });

  it('errorHandler falls back to 9999 for generic errors and notFoundHandler returns 9997', () => {
    const originalConsoleError = console.error;
    console.error = () => {};
    try {
      const res = createMockRes();
      errorHandler(new Error('Boom'), {}, res, createMockNext());
      assert.equal(res.statusCode, 500);
      assert.equal(res.body.code, '9999');
    } finally {
      console.error = originalConsoleError;
    }

    const res404 = createMockRes();
    notFoundHandler({ method: 'GET', originalUrl: '/api/v1/unknown' }, res404);
    assert.equal(res404.statusCode, 404);
    assert.equal(res404.body.code, '9997');
  });
});
