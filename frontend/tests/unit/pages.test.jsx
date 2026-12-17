import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LoginPage from '../../src/pages/auth/LoginPage';
import RegisterPage from '../../src/pages/auth/RegisterPage';
import PatientDashboard from '../../src/pages/patient/PatientDashboard';
import DoctorQueue from '../../src/pages/doctor/DoctorQueue';
import apiClient from '../../src/services/apiClient';

vi.mock('../../src/services/apiClient', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('pages/* unit & behavior tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('LoginPage renders empty phone and password fields with autoComplete disabled', () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );
    const phoneInput = screen.getByPlaceholderText('0912 345 678');
    const passInput = screen.getByPlaceholderText('••••••••');
    expect(phoneInput.value).toBe('');
    expect(passInput.value).toBe('');
    expect(phoneInput.getAttribute('autocomplete')).toBe('off');
    expect(passInput.getAttribute('autocomplete')).toBe('new-password');
  });

  it('RegisterPage renders empty demographic inputs without prefilled defaults', () => {
    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    );
    expect(screen.getByPlaceholderText('Ví dụ: Nguyễn Thị Mai').value).toBe('');
    expect(screen.getByPlaceholderText('Ví dụ: 0988 776 655').value).toBe('');
    expect(screen.getByPlaceholderText('1995').value).toBe('');
    expect(screen.getByPlaceholderText('162').value).toBe('');
    expect(screen.getByPlaceholderText('54').value).toBe('');
    expect(screen.getByPlaceholderText('Ví dụ: Hà Nội').value).toBe('');
    expect(screen.getByPlaceholderText('Ví dụ: Hà Nội').getAttribute('autocomplete')).toBe('street-address');
  });

  it('PatientDashboard displays loaded medical record code and doctor conclusion', async () => {
    localStorage.setItem('user', JSON.stringify({ user_id: 357, full_name: 'BN Test' }));
    apiClient.get.mockImplementation((url) => {
      if (url === '/profile') return Promise.resolve({ data: { user_id: 357, full_name: 'BN Test' } });
      if (url.includes('/history')) {
        return Promise.resolve({
          data: [
            {
              medical_record_id: 114,
              record_code: 'HS-114',
              status: 'in_progress',
              diagnosis: 'Mày đay mạn tính tự phát - Test',
            },
          ],
        });
      }
      if (url.includes('/uas7-scores/patient/')) {
        return Promise.resolve({
          data: [{ score_date: '2026-12-12', daily_score: 4, hss7: 2, iss7: 2 }],
        });
      }
      return Promise.resolve({ data: [] });
    });

    render(
      <MemoryRouter>
        <PatientDashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('HS-114')).toBeInTheDocument();
      expect(screen.getByText('Mày đay mạn tính tự phát - Test')).toBeInTheDocument();
      expect(screen.getByText('Đang khám lâm sàng')).toBeInTheDocument();
    });
  });

  it('DoctorQueue renders search input supporting HS code placeholder', async () => {
    apiClient.get.mockResolvedValue({ data: [] });
    render(
      <MemoryRouter>
        <DoctorQueue />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Tìm mã HS, tên, SĐT, HIS, BHYT...')).toBeInTheDocument();
    });
  });
});
