import { chromium, Browser, BrowserContext, Page } from "playwright";
import fs from "fs";
import path from "path";
import os from "os";

const SESSION_DIR = path.join(os.homedir(), ".linkedin-mcp-session");

let browser: Browser | null = null;
let context: BrowserContext | null = null;

/**
 * Returns the shared visible browser context (launching the browser and
 * restoring the saved session if needed) together with a fresh page.
 * The caller is responsible for closing the page.
 */
export async function getBrowser(): Promise<{ context: BrowserContext; page: Page }> {
  if (!browser || !browser.isConnected()) {
    // A previous context belongs to the old (closed) browser, so drop it.
    context = null;
    browser = await chromium.launch({
      headless: false, // visible so user can log in manually
    });
  }

  if (!context) {
    context = await browser.newContext({
      storageState: loadSession(),
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      viewport: { width: 1280, height: 800 },
    });
  }

  const page = await context.newPage();
  return { context, page };
}

/** Returns the saved session file path, or undefined when none exists yet. */
function loadSession(): string | undefined {
  const sessionFile = path.join(SESSION_DIR, "state.json");
  if (fs.existsSync(sessionFile)) {
    return sessionFile;
  }
  return undefined;
}

/** Writes the current context's cookies and storage to the session file. */
export async function saveSession(): Promise<void> {
  if (!context) return;
  if (!fs.existsSync(SESSION_DIR)) {
    fs.mkdirSync(SESSION_DIR, { recursive: true, mode: 0o700 });
  }
  const sessionFile = path.join(SESSION_DIR, "state.json");
  await context.storageState({ path: sessionFile });
  // The file holds login cookies, so keep it readable by the owner only.
  fs.chmodSync(sessionFile, 0o600);
}

/** Closes the shared context and browser, if open, and forgets them. */
export async function closeBrowser(): Promise<void> {
  try {
    if (context) {
      await context.close();
    }
  } finally {
    // Always close the browser, even if closing the context failed.
    context = null;
    if (browser) {
      const b = browser;
      browser = null;
      await b.close();
    }
  }
}
