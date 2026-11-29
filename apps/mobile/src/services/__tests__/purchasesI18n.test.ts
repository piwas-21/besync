jest.mock('react-native-purchases', () => ({
  __esModule: true,
  default: {
    configure: jest.fn(),
    getAppUserID: jest.fn(),
    logIn: jest.fn(),
    isAnonymous: jest.fn(),
    logOut: jest.fn(),
    getOfferings: jest.fn(),
    purchasePackage: jest.fn(),
    restorePurchases: jest.fn(),
  },
}));

import { setLocaleForTests } from '../../i18n';
import {
  getOfferingPackages,
  loginPurchases,
  purchasePackage,
  purchasesUnavailableMessage,
  restorePurchases,
  type PurchasesPackage,
} from '../purchases';

const mockPurchases = jest.requireMock('react-native-purchases').default as Record<string, jest.Mock>;
const pkg = {} as PurchasesPackage;
const KEYS = ['EXPO_PUBLIC_REVENUECAT_IOS_KEY', 'EXPO_PUBLIC_REVENUECAT_ANDROID_KEY'];

describe('T-110 purchases errors follow the app language', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setLocaleForTests('nl');
    KEYS.forEach((k) => (process.env[k] = 'test-key'));
    mockPurchases.getAppUserID.mockResolvedValue('u1');
  });
  afterEach(() => {
    setLocaleForTests(null);
    KEYS.forEach((k) => delete process.env[k]);
  });

  it('says in Dutch that purchases are unavailable (read at throw time)', async () => {
    KEYS.forEach((k) => delete process.env[k]);
    expect(purchasesUnavailableMessage()).toBe('Aankopen zijn niet beschikbaar in deze versie');
    await expect(getOfferingPackages()).rejects.toThrow('Aankopen zijn niet beschikbaar in deze versie');
  });

  it.each([
    ['2', 'Er was een probleem met de store. Probeer het zo meteen opnieuw.'],
    ['6', 'Je hebt dit al. Probeer Aankopen herstellen.'],
    ['10', 'Geen verbinding. Controleer je internet en probeer het opnieuw.'],
    ['20', 'Je betaling is in behandeling. Premium wordt actief zodra die is voltooid.'],
    ['999', 'Er ging iets mis. Probeer het opnieuw.'],
  ])('maps store code %s to Dutch', async (code, expected) => {
    await loginPurchases('u1');
    mockPurchases.purchasePackage.mockRejectedValueOnce({ code });
    await expect(purchasePackage(pkg)).rejects.toThrow(expected);
  });

  it('a cancelled purchase stays silent', async () => {
    await loginPurchases('u1');
    mockPurchases.purchasePackage.mockRejectedValueOnce({ userCancelled: true });
    await expect(purchasePackage(pkg)).resolves.toBe('cancelled');
  });

  it('maps a failed restore to Dutch', async () => {
    await loginPurchases('u1');
    mockPurchases.restorePurchases.mockRejectedValueOnce({ code: '35' });
    await expect(restorePurchases()).rejects.toThrow('Geen verbinding. Controleer je internet en probeer het opnieuw.');
  });

  it('says in Dutch that the purchase cannot start when the identity does not match', async () => {
    await loginPurchases('u1');
    mockPurchases.getAppUserID.mockResolvedValue('someone-else');
    await expect(purchasePackage(pkg)).rejects.toThrow('De aankoop kan niet starten, controleer je verbinding');
  });
});
