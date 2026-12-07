/**
 * The guided demo drives the real interface. Each step says which page to show, what to say,
 * and which real controls to use. Nothing here is recorded or faked.
 */
export interface TourApi {
  /** Waits for a control, highlights it, then clicks it like a user would. */
  click(selector: string): Promise<void>;
  wait(selector: string): Promise<HTMLElement>;
  setValue(selector: string, value: string): Promise<void>;
  sleep(ms: number): Promise<void>;
  /** Marks the scene ready, then holds it long enough to read. */
  show(ms?: number): Promise<void>;
  highlight(selector: string | null): void;
  /** How many cleaning steps the Cleaning Studio is showing. */
  version(): number;
  /** Waits until the Studio has applied a change and finished checking the data again. */
  settled(previous: number): Promise<void>;
}

export interface TourStep {
  id: string;
  route: string;
  title: string;
  text: string;
  /** Elements that must exist before the step starts. */
  wait?: string[];
  highlight?: string;
  act?: (api: TourApi) => Promise<void>;
}

const APPLY = '[data-tour="apply"]:not([disabled])';
const PREVIEW_READY = '[data-tour="preview"][data-tour-state="ready"]';
const VALIDATED = '[data-tour="validation"][data-tour-state="ready"]';
const issue = (id: string) => `[data-tour="issue:${id}"]`;

async function applyFix(api: TourApi, confirm = false) {
  const before = api.version();
  await api.click(APPLY);
  if (confirm) await api.click('[data-tour="confirm"]');
  await api.settled(before);
}

/** Selects a problem, shows its preview, then applies the fix. */
async function fix(api: TourApi, id: string, confirm = false) {
  await api.click(issue(id));
  await api.wait(PREVIEW_READY);
  await api.show();
  await applyFix(api, confirm);
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: "welcome",
    route: "/",
    title: "Welcome to CSV Clinic",
    text: "This guided demo runs the real app on a fictional customer list. You will see a messy CSV go from import to a clean export. Nothing is saved, and no file on your computer is touched.",
    highlight: '[data-tour="demo-card"]',
  },
  {
    id: "workspace",
    route: "/workspace",
    title: "1. Your data, exactly as imported",
    text: "Workspace shows every row. This file has 157 rows and 7 columns, with duplicates, odd dates and mixed capitalization. The original stays untouched for the whole demo.",
    wait: ['[data-tour="table"]'],
    highlight: '[data-tour="table"]',
  },
  {
    id: "workspace-sort",
    route: "/workspace",
    title: "Sorting and search change only the view",
    text: "Clicking a column header sorts the view. The data itself is not changed, so you can look around freely.",
    wait: ['[data-tour="table"]'],
    highlight: '[data-tour="table"]',
    act: async (api) => {
      await api.click('[data-tour="sort:city"]');
    },
  },
  {
    id: "profile",
    route: "/profile",
    title: "2. Understand it with Data Profile",
    text: "The profile checks every column for its type, missing values, duplicates and spread. Here it already shows exact duplicate rows and empty cells.",
    wait: ['[data-tour="summary"]'],
    highlight: '[data-tour="summary"]',
  },
  {
    id: "profile-dates",
    route: "/profile",
    title: "Each column has its own profile",
    text: "The signup_date column mixes several date formats. The profile lists every format it found, which is why this column needs normalizing.",
    wait: ['[data-tour="summary"]'],
    highlight: '[data-tour="detail"]',
    act: async (api) => {
      await api.click('[data-tour="column:signup_date"]');
    },
  },
  {
    id: "profile-spend",
    route: "/profile",
    title: "Numbers can hide as text",
    text: "monthly_spend is flagged as numbers stored as text, because some values carry a dollar sign and commas. That stops them from being used as numbers.",
    wait: ['[data-tour="summary"]'],
    highlight: '[data-tour="detail"]',
    act: async (api) => {
      await api.click('[data-tour="column:monthly_spend"]');
    },
  },
  {
    id: "studio",
    route: "/studio",
    title: "3. Find and fix problems in Cleaning Studio",
    text: "Every detected problem is listed with a severity and the number of rows it affects. Some have a suggested fix, and some are shown without one when no safe fix exists.",
    wait: ['[data-tour="issues"][data-tour-state="ready"]'],
    highlight: '[data-tour="issues"]',
  },
  {
    id: "fix-duplicates",
    route: "/studio",
    title: "Preview first, then apply",
    text: "Selecting a problem previews its fix. Here the preview lists the exact duplicate rows that would be removed. Nothing changes until you apply, and removing rows asks you to confirm.",
    wait: ['[data-tour="issues"][data-tour-state="ready"]'],
    highlight: '[data-tour="preview"]',
    act: (api) => fix(api, "duplicate_rows:all", true),
  },
  {
    id: "fix-capitalization",
    route: "/studio",
    title: "Make capitalization consistent",
    text: "Lahore, lahore and LAHORE become one spelling, using the most common one. Changed cells are highlighted with their before and after values.",
    wait: ['[data-tour="issues"][data-tour-state="ready"]'],
    highlight: '[data-tour="preview"]',
    act: (api) => fix(api, "capitalization:3"),
  },
  {
    id: "fix-dates",
    route: "/studio",
    title: "One date format",
    text: "Dates written four different ways are converted to one format. The app works out whether slash dates are day first or month first from your data, and asks you when it cannot tell.",
    wait: ['[data-tour="issues"][data-tour-state="ready"]'],
    highlight: '[data-tour="preview"]',
    act: (api) => fix(api, "date_formats:4"),
  },
  {
    id: "fix-numbers",
    route: "/studio",
    title: "Turn text back into numbers",
    text: "Dollar signs and commas are removed so the column holds real numbers. Anything that cannot be converted is left as it was, so no value is ever lost.",
    wait: ['[data-tour="issues"][data-tour-state="ready"]'],
    highlight: '[data-tour="preview"]',
    act: (api) => fix(api, "numbers_as_text:6"),
  },
  {
    id: "safe-fixes",
    route: "/studio",
    title: "Safe fixes in one click",
    text: "Apply safe fixes trims stray spaces and removes empty rows together. These are the changes that never alter what a value means.",
    wait: ['[data-tour="issues"][data-tour-state="ready"]'],
    highlight: '[data-tour="safe-fixes"]',
    act: async (api) => {
      const before = api.version();
      await api.click('[data-tour="safe-fixes"]:not([disabled])');
      await api.settled(before);
    },
  },
  {
    id: "emails",
    route: "/studio",
    title: "Some problems need a human",
    text: "Invalid and missing emails need real addresses, so CSV Clinic explains the problem and shows the affected rows instead of guessing. You decide what to do with them.",
    wait: ['[data-tour="issues"][data-tour-state="ready"]'],
    highlight: '[data-tour="settings"]',
    act: async (api) => {
      await api.click(issue("invalid_email:2"));
    },
  },
  {
    id: "history",
    route: "/history",
    title: "4. Every change is recorded",
    text: "History lists each step with what it changed. You can undo, redo, jump back to any earlier state, or remove a single step. Watch it undo and redo the last step.",
    wait: ['[data-tour="timeline"]'],
    highlight: '[data-tour="timeline"]',
    act: async (api) => {
      await api.click('[data-tour="undo"]:not([disabled])');
      await api.sleep(1800);
      await api.click('[data-tour="redo"]:not([disabled])');
      await api.sleep(600);
    },
  },
  {
    id: "compare",
    route: "/workspace",
    title: "Compare with the original any time",
    text: "Workspace can show the original or the cleaned data. Here it switches to the original, then back. The original file is never modified.",
    wait: ['[data-tour="view-select"]'],
    highlight: '[data-tour="view-select"]',
    act: async (api) => {
      await api.setValue('[data-tour="view-select"]', "original");
      await api.sleep(2500);
      await api.setValue('[data-tour="view-select"]', "cleaned");
    },
  },
  {
    id: "validation",
    route: "/export",
    title: "5. Validate the result",
    text: "Validation runs every check again on the cleaned data and compares it with the original: what was resolved, what remains, and anything new.",
    wait: ['[data-tour="validate"]'],
    highlight: '[data-tour="results"]',
    act: async (api) => {
      await api.click('[data-tour="validate"]:not([disabled])');
      await api.sleep(300);
      await api.wait(VALIDATED);
    },
  },
  {
    id: "rules",
    route: "/export",
    title: "Add your own rules",
    text: "You can add column rules, such as age must be a number from 18 to 70. Rules are checked on the cleaned data every time you validate.",
    wait: ['[data-tour="validate"]'],
    highlight: '[data-tour="rules-list"]',
    act: async (api) => {
      await api.setValue('[data-tour="rule-column"]', "age");
      await api.setValue('[data-tour="rule-type"]', "number_range");
      await api.setValue('[data-tour="rule-min"]', "18");
      await api.setValue('[data-tour="rule-max"]', "70");
      await api.click('[data-tour="rule-add"]');
      await api.sleep(400);
      await api.click('[data-tour="validate"]:not([disabled])');
      await api.sleep(300);
      await api.wait(VALIDATED);
    },
  },
  {
    id: "export",
    route: "/export",
    title: "6. Export and repeat",
    text: "Export the cleaned CSV, a recipe, the history, or a Python script that repeats these exact steps on another file. The demo skips the download so nothing is written to your computer.",
    wait: ['[data-tour="export-panel"]'],
    highlight: '[data-tour="export-panel"]',
  },
];
