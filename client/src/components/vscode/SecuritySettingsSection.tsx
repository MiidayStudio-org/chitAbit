import React, { useEffect, useState } from 'react';
import { Shield, Lock, Smartphone, MapPin, HardDrive, Trash2, KeyRound, Check } from 'lucide-react';
import { getOrCreateIdentityKeyPair } from '../../utils/secretCrypto';

interface SecuritySettingsData {
  app_lock_enabled: boolean;
  two_fa_enabled: boolean;
  city: string;
  discoverable: boolean;
  pro_storage_tier: boolean;
  public_key_jwk: string | null;
}

interface SessionItem {
  id: string;
  device_name: string;
  ip_address: string;
  last_active_at: number;
}

type PrivacyScope = 'everyone' | 'contacts' | 'nobody';

interface PrivacySettingsData {
  last_seen: PrivacyScope;
  profile_photo: PrivacyScope;
  who_can_dm: PrivacyScope;
  who_can_call: PrivacyScope;
}

export const SecuritySettingsSection: React.FC = () => {
  const [settings, setSettings] = useState<SecuritySettingsData>({
    app_lock_enabled: false,
    two_fa_enabled: false,
    city: 'Vasai-Virar',
    discoverable: true,
    pro_storage_tier: false,
    public_key_jwk: null,
  });
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string>('');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [twoFaPinInput, setTwoFaPinInput] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [privacy, setPrivacy] = useState<PrivacySettingsData>({
    last_seen: 'everyone',
    profile_photo: 'everyone',
    who_can_dm: 'everyone',
    who_can_call: 'everyone',
  });

  useEffect(() => {
    fetch('/api/platform/security')
      .then((r) => r.json())
      .then((d: { settings?: SecuritySettingsData; sessions?: SessionItem[]; currentSessionId?: string }) => {
        if (d.settings) setSettings(d.settings);
        if (d.sessions) setSessions(d.sessions);
        if (d.currentSessionId) setCurrentSessionId(d.currentSessionId);
      })
      .catch(() => {});

    fetch('/api/platform/privacy')
      .then((r) => r.json())
      .then((d: { privacy?: PrivacySettingsData }) => {
        if (d.privacy) setPrivacy(d.privacy);
      })
      .catch(() => {});
  }, []);

  const updatePrivacy = async (patch: Partial<{
    lastSeen: PrivacyScope;
    profilePhoto: PrivacyScope;
    whoCanDm: PrivacyScope;
    whoCanCall: PrivacyScope;
  }>) => {
    const nextPayload = {
      lastSeen: patch.lastSeen ?? privacy.last_seen,
      profilePhoto: patch.profilePhoto ?? privacy.profile_photo,
      whoCanDm: patch.whoCanDm ?? privacy.who_can_dm,
      whoCanCall: patch.whoCanCall ?? privacy.who_can_call,
    };
    const res = await fetch('/api/platform/privacy', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(nextPayload),
    });
    if (res.ok) {
      const data = (await res.json()) as { privacy?: PrivacySettingsData };
      if (data.privacy) setPrivacy(data.privacy);
      setSavedNotice('Privacy updated');
      setTimeout(() => setSavedNotice(null), 2000);
    }
  };

  const updateSecurity = async (patch: Record<string, unknown>, label: string) => {
    try {
      const res = await fetch('/api/platform/security', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = (await res.json()) as { settings?: SecuritySettingsData };
      if (res.ok && data.settings) {
        setSettings(data.settings);
        localStorage.setItem('chitabit_pro_storage', String(data.settings.pro_storage_tier));
        if (patch.appLockPasscode) {
          localStorage.setItem('chitabit_app_lock_passcode', String(patch.appLockPasscode));
        } else if (patch.appLockEnabled === false) {
          localStorage.removeItem('chitabit_app_lock_passcode');
        }
        setSavedNotice(label);
        setTimeout(() => setSavedNotice(null), 2000);
      }
    } catch {
      // Ignore network errors
    }
  };

  const publishEcdhKey = async () => {
    const kp = await getOrCreateIdentityKeyPair();
    await updateSecurity({ publicKeyJwk: JSON.stringify(kp.publicKeyJwk) }, 'ECDH E2EE Key Published');
  };

  const revokeSession = async (id: string) => {
    await fetch(`/api/platform/sessions/${id}`, { method: 'DELETE' });
    setSessions((prev) => prev.filter((s) => s.id !== id));
  };

  return (
    <div className="mt-8 pt-6 border-t border-[#3c3c3c] space-y-6 font-vscode-ui">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#007acc]" />
          <h3 className="text-sm font-semibold text-[#cccccc]">
            Security, Privacy, Storage & Discovery
          </h3>
        </div>
        {savedNotice && (
          <span className="text-xs text-[#89d185] flex items-center gap-1">
            <Check className="w-3.5 h-3.5" />
            {savedNotice}
          </span>
        )}
      </div>

      {/* App Lock Passcode */}
      <div className="p-4 rounded-lg bg-[#181818] border border-[#3c3c3c] space-y-2.5">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-[#cccccc] flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#007acc]" />
              <span>App Lock Passcode</span>
            </div>
            <p className="text-[11px] text-[#858585]">
              Lock the workspace with a local passcode when idle or reloading.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.app_lock_enabled}
            onChange={(e) => void updateSecurity({ appLockEnabled: e.target.checked }, 'App Lock updated')}
            className="accent-[#007acc] cursor-pointer"
          />
        </div>
        <div className="flex gap-2">
          <input
            type="password"
            value={passcodeInput}
            onChange={(e) => setPasscodeInput(e.target.value)}
            placeholder="Set 4+ digit passcode"
            className="flex-1 bg-[#252526] border border-[#3c3c3c] rounded px-2.5 py-1 text-xs text-[#cccccc] outline-none focus:border-[#007acc]"
          />
          <button
            type="button"
            onClick={() => {
              if (passcodeInput.trim().length >= 4) {
                void updateSecurity(
                  { appLockEnabled: true, appLockPasscode: passcodeInput.trim() },
                  'Passcode saved'
                );
                setPasscodeInput('');
              }
            }}
            className="px-3 py-1 rounded bg-[#007acc] text-white text-xs font-semibold cursor-pointer"
          >
            Save
          </button>
        </div>
      </div>

      {/* Two-Step Verification (2FA) & E2EE Keys */}
      <div className="p-4 rounded-lg bg-[#181818] border border-[#3c3c3c] space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-[#cccccc] flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-[#89d185]" />
              <span>Two-Step Verification (2FA) & ECDH Keys</span>
            </div>
            <p className="text-[11px] text-[#858585]">
              Username-only discovery (no phone number required) with optional 2FA PIN and Web Crypto ECDH keys.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.two_fa_enabled}
            onChange={(e) => void updateSecurity({ twoFaEnabled: e.target.checked }, '2FA updated')}
            className="accent-[#007acc] cursor-pointer"
          />
        </div>

        <div className="flex gap-2">
          <input
            type="password"
            value={twoFaPinInput}
            onChange={(e) => setTwoFaPinInput(e.target.value)}
            placeholder="Set 2FA PIN"
            className="flex-1 bg-[#252526] border border-[#3c3c3c] rounded px-2.5 py-1 text-xs text-[#cccccc] outline-none focus:border-[#007acc]"
          />
          <button
            type="button"
            onClick={() => {
              if (twoFaPinInput.trim().length >= 4) {
                void updateSecurity(
                  { twoFaEnabled: true, twoFaPin: twoFaPinInput.trim() },
                  '2FA PIN saved'
                );
                setTwoFaPinInput('');
              }
            }}
            className="px-3 py-1 rounded bg-[#3c3c3c] hover:bg-[#474747] text-[#cccccc] text-xs font-semibold cursor-pointer"
          >
            Set PIN
          </button>
          <button
            type="button"
            onClick={() => void publishEcdhKey()}
            className="px-3 py-1 rounded bg-[#89d185]/20 border border-[#89d185]/40 text-[#89d185] text-xs font-semibold cursor-pointer"
          >
            {settings.public_key_jwk ? 'Rotate E2EE Key' : 'Enable E2EE Key'}
          </button>
        </div>
      </div>

      {/* Granular Privacy Controls */}
      <div className="p-4 rounded-lg bg-[#181818] border border-[#3c3c3c] space-y-2.5">
        <div className="text-xs font-semibold text-[#cccccc] flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5 text-[#89d185]" />
          <span>Granular Privacy Controls</span>
        </div>
        {(
          [
            { label: 'Last Seen & Online', value: privacy.last_seen, key: 'lastSeen' as const },
            { label: 'Profile Photo Visibility', value: privacy.profile_photo, key: 'profilePhoto' as const },
            { label: 'Who Can DM You', value: privacy.who_can_dm, key: 'whoCanDm' as const },
            { label: 'Who Can Call You', value: privacy.who_can_call, key: 'whoCanCall' as const },
          ] as const
        ).map((item) => (
          <div key={item.key} className="flex items-center justify-between text-xs">
            <span className="text-[#9d9d9d]">{item.label}</span>
            <select
              value={item.value}
              onChange={(e) => void updatePrivacy({ [item.key]: e.target.value as PrivacyScope })}
              className="bg-[#252526] border border-[#3c3c3c] rounded px-2.5 py-1 text-xs text-[#cccccc] outline-none"
            >
              <option value="everyone">Everyone</option>
              <option value="contacts">Contacts</option>
              <option value="nobody">Nobody</option>
            </select>
          </div>
        ))}
      </div>

      {/* Location Discovery & 4GB Storage Tier */}
      <div className="p-4 rounded-lg bg-[#181818] border border-[#3c3c3c] space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#cccccc]">
            <MapPin className="w-3.5 h-3.5 text-[#007acc]" />
            <span>Developer Discovery City</span>
          </div>
          <select
            value={settings.city}
            onChange={(e) => void updateSecurity({ city: e.target.value }, 'City updated')}
            className="bg-[#252526] border border-[#3c3c3c] rounded px-2.5 py-1 text-xs text-[#cccccc] outline-none"
          >
            {['Vasai-Virar', 'Mumbai', 'Bengaluru', 'Pune', 'Remote'].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs text-[#cccccc]">
            <HardDrive className="w-3.5 h-3.5 text-[#3794ff]" />
            <span>Pro Cloud Storage Tier (4 GB max upload vs 2 GB standard)</span>
          </div>
          <input
            type="checkbox"
            checked={settings.pro_storage_tier}
            onChange={(e) =>
              void updateSecurity({ proStorageTier: e.target.checked }, 'Storage tier updated')
            }
            className="accent-[#007acc] cursor-pointer"
          />
        </div>
      </div>

      {/* Active Multi-Device Sessions */}
      <div className="p-4 rounded-lg bg-[#181818] border border-[#3c3c3c] space-y-2.5">
        <div className="text-xs font-semibold text-[#cccccc] flex items-center gap-1.5">
          <Smartphone className="w-3.5 h-3.5 text-[#007acc]" />
          <span>Active Sessions ({sessions.length})</span>
        </div>

        <div className="space-y-1.5">
          {sessions.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between px-3 py-2 rounded bg-[#252526] border border-[#3c3c3c] text-xs"
            >
              <div>
                <div className="text-[#cccccc] font-vscode-code">
                  {s.device_name}{' '}
                  {s.id === currentSessionId && (
                    <span className="text-[10px] text-[#89d185] ml-1">(Current)</span>
                  )}
                </div>
                <div className="text-[10px] text-[#858585]">
                  IP: {s.ip_address} • Active {new Date(s.last_active_at).toLocaleTimeString()}
                </div>
              </div>
              {s.id !== currentSessionId && (
                <button
                  type="button"
                  onClick={() => void revokeSession(s.id)}
                  className="p-1 text-[#f48771] hover:bg-[#3c3c3c] rounded cursor-pointer"
                  title="Revoke Session"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
