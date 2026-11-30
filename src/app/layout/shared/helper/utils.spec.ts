import { MenuItem } from '../models/menu.model';
import { filterMenuByRole } from './utils';

describe('filterMenuByRole - Historial de transferencias', () => {
  const menu: MenuItem[] = [
    {
      key: 'admin-section',
      adminOnly: true,
      countryAdminAllowed: true,
      children: [{ key: 'admin-transfer-history', adminOnly: true, countryAdminAllowed: true }],
    },
    { key: 'cases-transfer-history', hideForAdmins: true },
  ];
  const keys = (items: MenuItem[]): (string | undefined)[] => items.flatMap((i) => [i.key, ...(i.children ? keys(i.children) : [])]);

  it('ADMIN lo ve solo en la sección Administrador', () => {
    expect(keys(filterMenuByRole(menu, true, false))).toEqual(['admin-section', 'admin-transfer-history']);
  });

  it('ADMIN_COUNTRY lo ve solo en la sección Administrador', () => {
    expect(keys(filterMenuByRole(menu, false, true))).toEqual(['admin-section', 'admin-transfer-history']);
  });

  it('el resto de roles lo ven en Casos y no ven la sección Administrador', () => {
    expect(keys(filterMenuByRole(menu, false, false))).toEqual(['cases-transfer-history']);
  });
});
