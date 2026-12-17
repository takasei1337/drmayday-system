const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { createMockRes, createMockNext } = require('./_testHelpers');

const {
  MERGED_RESPONSE_CODES,
  DETAIL_TO_MERGED_CODE,
  mapToMergedCode,
  resolveMergedCode,
  createSheetError,
  sheetSuccess,
  sheetError,
  successResponse,
  errorResponse,
  sheetRawSuccess,
  handleControllerError,
} = require('../../src/common/response');

describe('common/response.js', () => {
  it('defines merged response code 1000 as OK (200) and 1001 as DB error (500)', () => {
    assert.equal(MERGED_RESPONSE_CODES[1000].code, '1000');
    assert.equal(MERGED_RESPONSE_CODES[1000].httpStatus, 200);
    assert.equal(MERGED_RESPONSE_CODES[1001].httpStatus, 500);
    assert.equal(MERGED_RESPONSE_CODES[9998].httpStatus, 401);
    assert.equal(MERGED_RESPONSE_CODES[1009].httpStatus, 403);
  });

  it('mapToMergedCode maps merged codes, detail codes, and falls back', () => {
    assert.equal(mapToMergedCode(1000), 1000);
    assert.equal(mapToMergedCode('9996'), 9996);
    assert.equal(mapToMergedCode(3001), DETAIL_TO_MERGED_CODE[3001]); // 9998
    assert.equal(mapToMergedCode(3102), 1009);
    assert.equal(mapToMergedCode(999999, 1004), 1004);
    assert.equal(mapToMergedCode('invalid', 1005), 1005);
  });

  it('resolveMergedCode handles Multer, PostgreSQL, Prisma, and HTTP status codes', () => {
    assert.equal(resolveMergedCode('LIMIT_FILE_SIZE'), 1006);
    assert.equal(resolveMergedCode('LIMIT_FILE_COUNT'), 1008);
    assert.equal(resolveMergedCode('ECONNREFUSED'), 1001);
    assert.equal(resolveMergedCode('P1001'), 1001);
    assert.equal(resolveMergedCode('23505'), 9996);
    assert.equal(resolveMergedCode('23503'), 9992);
    assert.equal(resolveMergedCode('22P02'), 1004);
    assert.equal(resolveMergedCode(null, 401), 9998);
    assert.equal(resolveMergedCode(null, 403), 1009);
    assert.equal(resolveMergedCode(null, 404), 9992);
    assert.equal(resolveMergedCode(null, 405), 9997);
    assert.equal(resolveMergedCode(null, 409), 9996);
    assert.equal(resolveMergedCode(null, 400), 1002);
    assert.equal(resolveMergedCode(null, 500), 9999);
  });

  it('createSheetError builds Error with merged code and statusCode', () => {
    const err = createSheetError('Không có quyền', 3102);
    assert.ok(err instanceof Error);
    assert.equal(err.message, 'Không có quyền');
    assert.equal(err.code, 1009);
    assert.equal(err.statusCode, 403);
  });

  it('sheetSuccess and successResponse return code "1000" envelope', () => {
    const res1 = createMockRes();
    sheetSuccess(res1, { id: 1 }, 'Thành công', 201, { total: 10 });
    assert.equal(res1.statusCode, 201);
    assert.deepEqual(res1.body, {
      code: '1000',
      message: 'Thành công',
      data: { id: 1 },
      total: 10,
    });

    const res2 = createMockRes();
    successResponse(res2, null, 'OK', 200);
    assert.equal(res2.statusCode, 200);
    assert.deepEqual(res2.body, { code: '1000', message: 'OK', data: {} });
  });

  it('sheetError, errorResponse, and sheetRawSuccess format error/raw payloads', () => {
    const resErr = createMockRes();
    sheetError(resErr, 'Token hết hạn', 401, 3001);
    assert.equal(resErr.statusCode, 401);
    assert.deepEqual(resErr.body, { code: '9998', message: 'Token hết hạn', data: {} });

    const resLegacy = createMockRes();
    errorResponse(resLegacy, 'Trùng lặp', 409, '23505');
    assert.equal(resLegacy.statusCode, 409);
    assert.equal(resLegacy.body.code, '9996');

    const resRaw = createMockRes();
    sheetRawSuccess(resRaw, { custom: true }, 202);
    assert.equal(resRaw.statusCode, 202);
    assert.deepEqual(resRaw.body, { custom: true });
  });

  it('handleControllerError routes coded errors to response and uncoded to next', () => {
    const res = createMockRes();
    const next = createMockNext();
    handleControllerError(res, next, { message: 'DB down', code: 'ECONNREFUSED' });
    assert.equal(res.statusCode, 503);
    assert.equal(res.body.code, '1001');
    assert.equal(next.calls.length, 0);

    const res2 = createMockRes();
    const next2 = createMockNext();
    const plainErr = new Error('Unexpected');
    handleControllerError(res2, next2, plainErr);
    assert.equal(next2.calls.length, 1);
    assert.equal(next2.calls[0], plainErr);
  });
});
