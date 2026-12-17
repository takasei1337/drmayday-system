import { describe, it, expect } from 'vitest';
import { UAS7_BANDS, getUas7Band, getDailyUasBand } from '../../src/utils/uas7';

describe('utils/uas7.js', () => {
  it('defines 5 canonical clinical UAS7 severity bands', () => {
    expect(UAS7_BANDS).toHaveLength(5);
    expect(UAS7_BANDS.map((b) => b.label)).toEqual([
      'Sạch bệnh',
      'Kiểm soát tốt',
      'Nhẹ',
      'Trung bình',
      'Nặng',
    ]);
  });

  it('getUas7Band maps weekly scores (0..42) and unrecorded scores accurately', () => {
    expect(getUas7Band(null).key).toBe('unrecorded');
    expect(getUas7Band(undefined).key).toBe('unrecorded');
    expect(getUas7Band(0).label).toBe('Sạch bệnh');
    expect(getUas7Band(4).label).toBe('Kiểm soát tốt');
    expect(getUas7Band(10).label).toBe('Nhẹ');
    expect(getUas7Band(20).label).toBe('Trung bình');
    expect(getUas7Band(35).label).toBe('Nặng');
    expect(getUas7Band(99).label).toBe('Nặng');
  });

  it('getDailyUasBand maps daily UAS scores (0..6) proportionally', () => {
    expect(getDailyUasBand(null).key).toBe('unrecorded');
    expect(getDailyUasBand(0).label).toBe('Sạch bệnh');
    expect(getDailyUasBand(1).label).toBe('Kiểm soát tốt');
    expect(getDailyUasBand(2).label).toBe('Nhẹ');
    expect(getDailyUasBand(4).label).toBe('Trung bình');
    expect(getDailyUasBand(6).label).toBe('Nặng');
  });
});
