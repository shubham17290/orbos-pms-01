// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SettingsPage from '../page';
import type { User } from '@backend/types/planner';

const routerPush = vi.fn();
const routerReplace = vi.fn();
const setTheme = vi.fn();
const notifyDataChanged = vi.fn();
const invalidate = vi.fn();
const toastSuccess = vi.fn();
const toastError = vi.fn();
const getAuthUser = vi.fn();
const getProfileForAuthUser = vi.fn();
const updateCurrentUser = vi.fn();
const signOut = vi.fn();
const exportUserData = vi.fn();
const deleteAccountData = vi.fn();
const createObjectURL = vi.fn(() => 'blob:fake-url');
const revokeObjectURL = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: routerPush, replace: routerReplace }),
  useSearchParams: () => ({ get: () => null, toString: () => '' }),
}));

vi.mock('next-themes', () => ({
  useTheme: () => ({ theme: 'dark', setTheme }),
}));

vi.mock('@/hooks/use-data-refresh', () => ({
  scopeForResourceKey: () => 'global',
  useDataRefresh: () => ({ version: 0, scopeVersions: {}, notifyDataChanged, invalidate }),
}));

vi.mock('sonner', () => ({
  toast: { success: (...args: unknown[]) => toastSuccess(...args), error: (...args: unknown[]) => toastError(...args) },
}));

vi.mock('@backend/services/auth.service', () => ({
  changePassword: vi.fn(),
  exchangeAuthCode: vi.fn(),
  getAuthUser: (...args: unknown[]) => getAuthUser(...args),
  getProfileForAuthUser: (...args: unknown[]) => getProfileForAuthUser(...args),
  requestEmailChange: vi.fn(),
  signOut: (...args: unknown[]) => signOut(...args),
  updateCurrentUser: (...args: unknown[]) => updateCurrentUser(...args),
  verifyEmailLink: vi.fn(),
}));

vi.mock('@backend/services/account.service', () => ({
  deleteAccountData: (...args: unknown[]) => deleteAccountData(...args),
  exportUserData: (...args: unknown[]) => exportUserData(...args),
}));

const userFixture: User = {
  id: 'user-1',
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  bio: 'Tester',
  theme: 'dark',
  dateFormat: 'MMM d, yyyy',
  timeFormat: '12',
  weekStartsOn: 1,
  createdAt: '2026-11-20T00:00:00.000Z',
  updatedAt: '2026-11-20T00:00:00.000Z',
};

beforeEach(() => {
  vi.clearAllMocks();
  getAuthUser.mockResolvedValue({ id: 'user-1', email: 'ada@example.com', name: 'Ada Lovelace', newEmail: null });
  getProfileForAuthUser.mockResolvedValue({ ...userFixture });
  updateCurrentUser.mockImplementation(async (patch: unknown) => ({ ...userFixture, ...(patch as object) }));
  signOut.mockResolvedValue(undefined);
  exportUserData.mockResolvedValue({ exportedAt: '2026-11-27T00:00:00.000Z', profiles: [userFixture] });
  deleteAccountData.mockResolvedValue(undefined);
  URL.createObjectURL = createObjectURL;
  URL.revokeObjectURL = revokeObjectURL;
});

afterEach(() => cleanup());

async function renderLoadedPage() {
  render(<SettingsPage />);
  await screen.findByRole('button', { name: 'Edit profile' });
}

describe('SettingsPage profile save', () => {
  it('refuses to save an empty name and never calls the service (M13)', async () => {
    const user = userEvent.setup();
    await renderLoadedPage();

    await user.click(screen.getByRole('button', { name: 'Edit profile' }));
    const nameInput = screen.getByDisplayValue('Ada Lovelace');
    await user.clear(nameInput);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(toastError).toHaveBeenCalledWith('Your name cannot be empty');
    });
    expect(updateCurrentUser).not.toHaveBeenCalled();
  });

  it('saves a non-empty name', async () => {
    const user = userEvent.setup();
    await renderLoadedPage();

    await user.click(screen.getByRole('button', { name: 'Edit profile' }));
    const nameInput = screen.getByDisplayValue('Ada Lovelace');
    await user.clear(nameInput);
    await user.type(nameInput, 'Ada Byron');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(updateCurrentUser).toHaveBeenCalledWith({ name: 'Ada Byron', bio: 'Tester' });
    });
    expect(toastSuccess).toHaveBeenCalledWith('Profile updated');
  });
});

describe('SettingsPage danger zone (M15)', () => {
  it('exports data as a JSON download', async () => {
    const user = userEvent.setup();
    await renderLoadedPage();

    await user.click(screen.getByRole('button', { name: 'Download my data (.json)' }));

    await waitFor(() => {
      expect(exportUserData).toHaveBeenCalled();
    });
    expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:fake-url');
    expect(toastSuccess).toHaveBeenCalledWith('Your data has been downloaded as a JSON file.');
  });

  it('keeps account deletion locked until DELETE is typed, then deletes and signs out', async () => {
    const user = userEvent.setup();
    await renderLoadedPage();

    await user.click(screen.getByRole('button', { name: 'Delete my account data…' }));
    const confirmButton = screen.getByRole('button', { name: 'Delete everything' });
    expect(confirmButton).toBeDisabled();

    const confirmInput = screen.getByLabelText('Type DELETE to confirm account deletion');
    await user.type(confirmInput, 'DELET');
    expect(confirmButton).toBeDisabled();
    await user.type(confirmInput, 'E');
    expect(confirmButton).toBeEnabled();

    await user.click(confirmButton);

    await waitFor(() => {
      expect(deleteAccountData).toHaveBeenCalled();
    });
    expect(signOut).toHaveBeenCalled();
    expect(routerPush).toHaveBeenCalledWith('/login');
  });

  it('states that the sign-in account itself is not deleted here', async () => {
    await renderLoadedPage();
    expect(
      screen.getByText(/Your sign-in account itself is not deleted here/, { exact: false }),
    ).toBeInTheDocument();
  });
});
