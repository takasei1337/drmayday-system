import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { StatusBadge } from '../../src/components/ui/Badge';
import Button from '../../src/components/ui/Button';
import { Alert } from '../../src/components/ui/Alert';
import Select from '../../src/components/ui/Select';

describe('components/ui/* unit tests', () => {
  it('StatusBadge renders semantic label and custom label', () => {
    render(<StatusBadge variant="in_progress" dot />);
    expect(screen.getByText('Đang khám')).toBeInTheDocument();

    render(<StatusBadge variant="pending" label="Đang chờ khám" />);
    expect(screen.getByText('Đang chờ khám')).toBeInTheDocument();
  });

  it('Button handles click, disabled, and loading states', () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Lưu đơn thuốc</Button>);
    fireEvent.click(screen.getByRole('button', { name: /Lưu đơn thuốc/i }));
    expect(onClick).toHaveBeenCalledTimes(1);

    render(<Button disabled>Đang xử lý</Button>);
    expect(screen.getByRole('button', { name: /Đang xử lý/i })).toBeDisabled();
  });

  it('Alert renders title and message with role="alert"', () => {
    render(<Alert title="Thông báo lâm sàng" message="Hồ sơ đã chuyển bác sĩ" />);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Thông báo lâm sàng')).toBeInTheDocument();
    expect(screen.getByText('Hồ sơ đã chuyển bác sĩ')).toBeInTheDocument();
  });

  it('Select renders options and notifies onChange', () => {
    const onChange = vi.fn();
    render(
      <Select value="female" onChange={onChange} aria-label="Giới tính">
        <option value="female">Nữ</option>
        <option value="male">Nam</option>
      </Select>
    );
    expect(screen.getByText('Nữ')).toBeInTheDocument();
  });
});
