import { describe, expect, it } from 'vitest';
import { iosMode, isIOS, isIOSNonSafari, isStandalone, readPlatformEnv, type PlatformEnv } from '../platform';

// User agent nyata
const UA = {
  iphoneSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  // Layar utama iOS: UA tanpa "Safari/..." tapi tetap iPhone
  iphoneHomeScreen: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  ipadOS: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
  macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  iphoneInstagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22C152 Instagram 361.0.0.35.82 (iPhone15,3; iOS 18_2; id_ID; id; scale=3.00; 1290x2796; 674117118)',
  androidChrome: 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  windowsChrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

const env = (userAgent: string, over: Partial<PlatformEnv> = {}): PlatformEnv => ({
  userAgent,
  maxTouchPoints: /iPhone|iPad|Android/.test(userAgent) ? 5 : 0,
  navigatorStandalone: /iPhone|iPad|Macintosh/.test(userAgent) ? false : undefined,
  displayModeStandalone: false,
  ...over,
});

describe('isIOS', () => {
  it('iPhone Safari, Chrome iOS, Instagram iOS = iOS', () => {
    expect(isIOS(env(UA.iphoneSafari))).toBe(true);
    expect(isIOS(env(UA.iphoneChrome))).toBe(true);
    expect(isIOS(env(UA.iphoneInstagram))).toBe(true);
  });
  it('iPadOS mengaku Macintosh tapi punya layar sentuh = iOS', () => {
    expect(isIOS(env(UA.ipadOS, { maxTouchPoints: 5 }))).toBe(true);
  });
  it('Mac Safari (tanpa sentuh), Android, Windows = bukan iOS', () => {
    expect(isIOS(env(UA.macSafari, { maxTouchPoints: 0 }))).toBe(false);
    expect(isIOS(env(UA.androidChrome))).toBe(false);
    expect(isIOS(env(UA.windowsChrome))).toBe(false);
  });
});

describe('isStandalone', () => {
  it('navigator.standalone true (ikon layar utama iOS)', () => {
    expect(isStandalone(env(UA.iphoneHomeScreen, { navigatorStandalone: true }))).toBe(true);
  });
  it('display-mode standalone (Android / iOS 16.4+)', () => {
    expect(isStandalone(env(UA.androidChrome, { displayModeStandalone: true }))).toBe(true);
    expect(isStandalone(env(UA.iphoneHomeScreen, { navigatorStandalone: undefined, displayModeStandalone: true }))).toBe(true);
  });
  it('tab Safari biasa: standalone false, display-mode browser', () => {
    expect(isStandalone(env(UA.iphoneSafari))).toBe(false);
  });
});

describe('iosMode (dasar banner & langkah onboarding)', () => {
  it('iPhone di Safari biasa = ios-browser → banner tampil', () => {
    expect(iosMode(env(UA.iphoneSafari))).toBe('ios-browser');
  });
  it('iPad di Safari biasa = ios-browser', () => {
    expect(iosMode(env(UA.ipadOS, { maxTouchPoints: 5 }))).toBe('ios-browser');
  });
  it('iPhone dari ikon layar utama = ios-standalone → banner tidak tampil', () => {
    expect(iosMode(env(UA.iphoneHomeScreen, { navigatorStandalone: true }))).toBe('ios-standalone');
  });
  it('Chrome iOS juga ios-browser (bukan standalone)', () => {
    expect(iosMode(env(UA.iphoneChrome))).toBe('ios-browser');
  });
  it('Android & desktop = not-ios, walau standalone', () => {
    expect(iosMode(env(UA.androidChrome))).toBe('not-ios');
    expect(iosMode(env(UA.androidChrome, { displayModeStandalone: true }))).toBe('not-ios');
    expect(iosMode(env(UA.macSafari, { maxTouchPoints: 0 }))).toBe('not-ios');
  });
});

describe('isIOSNonSafari', () => {
  it('Chrome iOS & Instagram = bukan Safari', () => {
    expect(isIOSNonSafari(env(UA.iphoneChrome))).toBe(true);
    expect(isIOSNonSafari(env(UA.iphoneInstagram))).toBe(true);
  });
  it('Safari iPhone, Safari iPad = Safari', () => {
    expect(isIOSNonSafari(env(UA.iphoneSafari))).toBe(false);
    expect(isIOSNonSafari(env(UA.ipadOS, { maxTouchPoints: 5 }))).toBe(false);
  });
  it('Chrome Android tidak dihitung', () => {
    expect(isIOSNonSafari(env(UA.androidChrome))).toBe(false);
  });
});

describe('readPlatformEnv', () => {
  it('aman dipanggil tanpa window (Node) → bukan iOS, bukan standalone', () => {
    const e = readPlatformEnv();
    expect(isStandalone(e)).toBe(false);
    expect(iosMode(e)).toBe('not-ios');
  });
});
