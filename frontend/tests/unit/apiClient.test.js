import { describe, it, expect, vi, beforeEach } from 'vitest';
import toast from 'react-hot-toast';
import apiClient from '../../src/services/apiClient';

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('services/apiClient.js', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('request interceptor attaches Bearer token and strips Content-Type for FormData', () => {
    localStorage.setItem('token', 'jwt-demo-token');
    const reqFulfilled = apiClient.interceptors.request.handlers[0].fulfilled;

    const jsonCfg = reqFulfilled({ headers: { 'Content-Type': 'application/json' }, data: {} });
    expect(jsonCfg.headers.Authorization).toBe('Bearer jwt-demo-token');
    expect(jsonCfg.headers['Content-Type']).toBe('application/json');

    const fd = new FormData();
    const fdCfg = reqFulfilled({ headers: { 'Content-Type': 'application/json' }, data: fd });
    expect(fdCfg.headers['Content-Type']).toBeUndefined();
  });

  it('response interceptor unwraps code "1000" and rejects non-1000 codes', async () => {
    const resHandler = apiClient.interceptors.response.handlers[0];
    const ok = resHandler.fulfilled({ data: { code: '1000', message: 'OK', data: { id: 1 } }, config: {} });
    expect(ok.code).toBe('1000');
    expect(ok.data.id).toBe(1);

    await expect(
      resHandler.fulfilled({ data: { code: '1001', message: 'Can not connect to DB.' }, config: {} })
    ).rejects.toThrow('Can not connect to DB.');
    expect(toast.error).toHaveBeenCalledWith('Can not connect to DB.');
  });
});
