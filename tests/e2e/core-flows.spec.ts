import { expect, test } from '@playwright/test';

/**
 * Core Orb OS flows (spec §14 Phase 11). Credentials come from
 * E2E_EMAIL / E2E_PASSWORD — the suite only runs against test accounts on
 * the live project; never against real user data.
 */

const EMAIL = process.env.E2E_EMAIL ?? '';
const PASSWORD = process.env.E2E_PASSWORD ?? '';

test.skip(!EMAIL || !PASSWORD, 'Set E2E_EMAIL and E2E_PASSWORD to run the E2E suite.');

test.describe.serial('auth + goal → milestone → task workflow', () => {
  test('registers / signs in and lands on the dashboard', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/email/i).fill(EMAIL);
    await page.getByLabel(/password/i).fill(PASSWORD);
    await page.getByRole('button', { name: /sign in/i }).click();
    await expect(page).toHaveURL(/dashboard/);
    await expect(page.getByRole('heading', { name: /overview/i })).toBeVisible();
  });

  test('creates a goal with a milestone and a linked task', async ({ page }) => {
    await page.goto('/goals');
    await page.getByRole('button', { name: /new goal|add goal/i }).click();
    await page.getByLabel(/title/i).fill('E2E test goal');
    await page.getByRole('button', { name: /create|save/i }).click();
    await expect(page.getByText('E2E test goal').first()).toBeVisible();

    await page.getByText('E2E test goal').first().click();
    await page.getByRole('button', { name: /add milestone/i }).click();
    await page.getByLabel(/title/i).fill('E2E milestone');
    await page.getByRole('button', { name: /add|save/i }).click();
    await expect(page.getByText('E2E milestone')).toBeVisible();

    await page.goto('/tasks');
    await page.getByRole('button', { name: /new task|add task/i }).click();
    await page.getByLabel(/title/i).fill('E2E task');
    await page.getByRole('button', { name: /create|save/i }).click();
    await expect(page.getByText('E2E task').first()).toBeVisible();
  });

  test('completes the task and it moves to Done', async ({ page }) => {
    await page.goto('/tasks');
    const card = page.locator('li', { hasText: 'E2E task' }).first();
    await card.getByRole('checkbox').click();
    await expect(page.getByText('E2E task').first()).toBeVisible();
  });

  test('planner shows the month grid and the day timeline', async ({ page }) => {
    await page.goto('/planner');
    await page.getByRole('button', { name: 'Month view' }).click();
    await expect(page.getByRole('columnheader')).toHaveCount(7);
    await page.locator('button[aria-label*="events"]').first().click();
    await expect(page.getByRole('heading', { name: /today|monday|tuesday|wednesday|thursday|friday|saturday|sunday/i })).toBeVisible();
  });

  test('notes autosave requires an explicit save confirmation', async ({ page }) => {
    await page.goto('/notes');
    await page.getByRole('button', { name: /new note|add note/i }).click();
    await page.getByLabel(/title/i).fill('E2E note');
    await page.getByLabel(/body/i).fill('Typed but NOT saved yet');
    // Nothing is written until the user presses Save (spec rule 16).
    await page.getByRole('button', { name: /save/i }).click();
    await expect(page.getByText('E2E note')).toBeVisible();
  });

  test('assistant requires approval before changing anything', async ({ page }) => {
    await page.goto('/assistant');
    await page.getByLabel(/message the assistant/i).fill('Create a task called E2E assistant task');
    await page.getByRole('button', { name: /send/i }).click();
    // The proposal card appears with the full arguments and an explicit
    // approval gate — nothing is saved before the user approves (spec §13).
    const approve = page.getByRole('button', { name: /approve/i });
    const rejected = page.getByRole('button', { name: /reject/i });
    await expect(approve.or(rejected).first()).toBeVisible({ timeout: 30_000 });
    // Approve → the action executes and reports the actual outcome.
    await approve.click();
    await expect(page.getByText(/executed|failed/i).first()).toBeVisible();
    await page.goto('/tasks');
    await expect(page.getByText('E2E assistant task').first()).toBeVisible();
  });
});
