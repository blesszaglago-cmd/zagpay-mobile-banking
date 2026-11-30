import { beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { useBank } from "@/lib/bank";
import { Auth } from "@/components/Auth";
import { AccountRouter, CustomerDashboard } from "@/components/Zagpay";
import { PaymentFlow } from "@/components/PaymentFlow";
const mocks = vi.hoisted(() => ({
  bank: {} as ReturnType<typeof useBank>,
  signIn: vi.fn(),
  setSession: vi.fn(),
  api: vi.fn(),
  update: vi.fn(),
  apply: vi.fn(),
  signOut: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("@/lib/bank", () => ({
  useBank: () => mocks.bank,
  BankProvider: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: { signInWithPassword: mocks.signIn, setSession: mocks.setSession },
  },
}));
const transaction = {
  id: "tx-1",
  recipient: "Demo top-up",
  account: "ZG0010000001",
  amount: 10000,
  direction: "in" as const,
  kind: "topup" as const,
  note: "Study funds",
  date: "2026-11-30T12:00:00Z",
  reference: "ZAG-TEST-1",
  balanceAfter: 250000,
};
beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  mocks.signIn.mockResolvedValue({ error: null });
  mocks.setSession.mockResolvedValue({ error: null });
  mocks.signOut.mockResolvedValue(undefined);
  mocks.refresh.mockResolvedValue(undefined);
  mocks.bank = {
    session: {
      user: { id: "user-1", email: "customer@example.com", user_metadata: {} },
    },
    snapshot: {
      mode: "sandbox",
      role: "customer",
      profile: {
        id: "user-1",
        fullName: "Demo Customer",
        phone: "0241234567",
        createdAt: "2026-11-30",
      },
      wallet: {
        id: "wallet-1",
        accountNumber: "ZG0010000001",
        balance: 250000,
        transactions: [transaction],
      },
    },
    loading: false,
    error: "",
    api: mocks.api,
    update: mocks.update,
    apply: mocks.apply,
    signOut: mocks.signOut,
    refresh: mocks.refresh,
  } as unknown as ReturnType<typeof useBank>;
});
describe("simple account entry", () => {
  it("shows only signin and signup, with no verification, recovery or device step", () => {
    render(<Auth />);
    expect(screen.getByRole("button", { name: "Sign in" })).toBeTruthy();
    expect(
      screen.queryByText(/verify|recovery|passkey|fingerprint/i),
    ).toBeNull();
  });
  it("signs in with email and password", async () => {
    const user = userEvent.setup();
    render(<Auth />);
    await user.type(
      screen.getByLabelText("Email address"),
      "customer@example.com",
    );
    await user.type(
      screen.getByLabelText("Password", { exact: true }),
      "fixture-password-1",
    );
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(mocks.signIn).toHaveBeenCalledWith({
      email: "customer@example.com",
      password: "fixture-password-1",
    });
  });
  it("shows a useful error and keeps the form available after a bad login", async () => {
    mocks.signIn.mockResolvedValue({ error: { code: "invalid_credentials" } });
    render(<Auth />);
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "customer@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password", { exact: true }), {
      target: { value: "wrong-password" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: "Sign in" }).closest("form")!,
    );
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "The email or password is incorrect. Please try again.",
    );
    expect(screen.getByLabelText("Email address")).toHaveProperty(
      "value",
      "customer@example.com",
    );
  });
  it("creates an account and accepts its immediate session without an email code", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          session: {
            access_token: "test-access",
            refresh_token: "test-refresh",
          },
        }),
        { status: 201 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<Auth />);
    await user.click(screen.getByRole("button", { name: "Create account" }));
    await user.type(screen.getByLabelText("Full name"), "New Customer");
    await user.type(screen.getByLabelText("Email address"), "new@example.com");
    await user.type(screen.getByLabelText("Phone number"), "0241234567");
    await user.type(
      screen.getByLabelText("Password", { exact: true }),
      "fixture-password-1",
    );
    await user.type(screen.getByLabelText("Choose a payment PIN"), "1684");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() =>
      expect(mocks.setSession).toHaveBeenCalledWith({
        access_token: "test-access",
        refresh_token: "test-refresh",
      }),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).toMatchObject({
      fullName: "New Customer",
      email: "new@example.com",
      phone: "0241234567",
      pin: "1684",
    });
    expect(body.role).toBeUndefined();
    expect(screen.queryByLabelText(/verification code/i)).toBeNull();
  });
  it("keeps signup details available after a duplicate account error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: "That email already has an account. Please sign in.",
          }),
          { status: 409 },
        ),
      ),
    );
    render(<Auth />);
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    for (const [label, value] of [
      ["Full name", "New Customer"],
      ["Email address", "new@example.com"],
      ["Phone number", "0241234567"],
      ["Password", "fixture-password-1"],
      ["Choose a payment PIN", "1684"],
    ])
      fireEvent.change(screen.getByLabelText(label, { exact: true }), {
        target: { value },
      });
    fireEvent.submit(
      screen.getByRole("button", { name: "Create account" }).closest("form")!,
    );
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "That email already has an account. Please sign in.",
    );
    expect(screen.getByLabelText("Full name")).toHaveProperty(
      "value",
      "New Customer",
    );
  });
  it("prevents duplicate signin submissions while one request is pending", async () => {
    let finish!: (value: { error: null }) => void;
    mocks.signIn.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    render(<Auth />);
    const form = screen
      .getByRole("button", { name: "Sign in" })
      .closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(mocks.signIn).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish({ error: null });
    });
  });
});
describe("dashboard access", () => {
  it("opens the customer dashboard from a customer session", () => {
    render(<AccountRouter />);
    expect(screen.getByRole("heading", { name: "Overview" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Send money" })).toBeTruthy();
    expect(
      screen.queryByRole("heading", { name: "Admin dashboard" }),
    ).toBeNull();
  });
  it("shows signin after logout instead of retaining the previous customer's dashboard", () => {
    const view = render(<AccountRouter />);
    mocks.bank = { ...mocks.bank, session: null, snapshot: null };
    view.rerender(<AccountRouter />);
    expect(screen.getByRole("button", { name: "Sign in" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send money" })).toBeNull();
  });
  it("opens the admin dashboard directly, with no wallet setup step", async () => {
    mocks.bank.snapshot = {
      mode: "sandbox",
      role: "admin",
      profile: null,
      wallet: null,
    };
    mocks.api.mockResolvedValue({
      totals: { customers: 1, balance: 250000, transfers: 0 },
      customers: [
        {
          id: "customer",
          fullName: "Registered Customer",
          phone: "0201234567",
          accountNumber: "ZG0010000002",
          balance: 250000,
        },
      ],
      transactions: [],
    });
    render(<AccountRouter />);
    expect(
      screen.getByRole("heading", { name: "Admin dashboard" }),
    ).toBeTruthy();
    expect(await screen.findByText("Registered Customer")).toBeTruthy();
    expect(mocks.api).toHaveBeenCalledWith("admin/overview");
    expect(screen.queryByText("Finish your account")).toBeNull();
  });
  it("ignores an admin URL hash for an ordinary customer", () => {
    window.location.hash = "admin";
    render(<AccountRouter />);
    expect(
      screen.queryByRole("heading", { name: "Admin dashboard" }),
    ).toBeNull();
    window.location.hash = "";
  });
  it("provides a retry when the dashboard service is unavailable", () => {
    mocks.bank = {
      ...mocks.bank,
      snapshot: null,
      error: "The account service is unavailable.",
    };
    render(<AccountRouter />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert")).toHaveProperty(
      "textContent",
      "The account service is unavailable.",
    );
  });
  it("lets admins search saved customers and sign out", async () => {
    mocks.bank.snapshot = {
      mode: "sandbox",
      role: "admin",
      profile: null,
      wallet: null,
    };
    mocks.api.mockResolvedValue({
      totals: { customers: 2, balance: 500000, transfers: 0 },
      customers: [
        {
          id: "a",
          fullName: "Alice Customer",
          phone: "0201234567",
          accountNumber: "ZG0010000002",
          balance: 250000,
        },
        {
          id: "b",
          fullName: "Bob Customer",
          phone: "0241234567",
          accountNumber: "ZG0010000003",
          balance: 250000,
        },
      ],
      transactions: [],
    });
    const user = userEvent.setup();
    render(<AccountRouter />);
    await screen.findByText("Alice Customer");
    await user.type(screen.getByLabelText("Search customers"), "Alice");
    expect(screen.queryByText("Bob Customer")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
  });
});
describe("customer interaction", () => {
  it("opens history, searches activity and shows stored transaction details", async () => {
    const user = userEvent.setup();
    render(<CustomerDashboard />);
    await user.click(
      within(
        screen.getByRole("navigation", { name: "Desktop navigation" }),
      ).getByRole("button", { name: "Transactions" }),
    );
    await user.type(
      screen.getByLabelText("Search transactions"),
      "does not exist",
    );
    expect(screen.getByText("No transactions found")).toBeTruthy();
    await user.clear(screen.getByLabelText("Search transactions"));
    await user.click(screen.getByRole("button", { name: /Demo top-up/ }));
    expect(
      screen.getByRole("dialog", { name: "Transaction details" }),
    ).toBeTruthy();
    expect(screen.getByText("ZAG-TEST-1")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: /download|export|share/i }),
    ).toBeNull();
  });
  it("saves a profile change and reports success", async () => {
    mocks.update.mockResolvedValue({});
    const user = userEvent.setup();
    render(<CustomerDashboard />);
    await user.click(
      within(
        screen.getByRole("navigation", { name: "Desktop navigation" }),
      ).getByRole("button", { name: "Your profile" }),
    );
    await user.clear(screen.getByLabelText("Full name"));
    await user.type(screen.getByLabelText("Full name"), "Updated Customer");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
      expect(mocks.update).toHaveBeenCalledWith("profile", {
        fullName: "Updated Customer",
      }),
    );
    expect(await screen.findByRole("status")).toHaveProperty(
      "textContent",
      expect.stringContaining("Your profile has been saved."),
    );
  });
  it("reviews a recipient and amount, confirms the PIN and shows the saved result", async () => {
    mocks.api
      .mockResolvedValueOnce({ name: "Other Customer", account: "0201234567" })
      .mockResolvedValueOnce({
        transaction: {
          id: "paid",
          recipient: "Other Customer",
          account: "0201234567",
          amount: 5010,
          direction: "out",
          kind: "transfer",
          created_at: "2026-11-30T12:00:00Z",
          reference: "ZAG-PAID",
          balance_after: 244990,
        },
        snapshot: { saved: true },
      });
    const user = userEvent.setup(),
      close = vi.fn();
    render(<PaymentFlow kind="transfer" onClose={close} />);
    await user.type(
      screen.getByLabelText("Recipient phone or account"),
      "0201234567",
    );
    await user.type(screen.getByLabelText("Amount (GHS)"), "50.10");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Other Customer")).toBeTruthy();
    await user.type(screen.getByLabelText("Payment PIN"), "1684");
    await user.click(screen.getByRole("button", { name: "Confirm transfer" }));
    expect(await screen.findByText("Money sent")).toBeTruthy();
    expect(screen.getByText("ZAG-PAID")).toBeTruthy();
    expect(mocks.apply).toHaveBeenCalledWith({ saved: true });
    const payment = JSON.parse(mocks.api.mock.calls[1][1].body);
    expect(payment.amount).toBe(5010);
    expect(payment.pin).toBe("1684");
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(close).toHaveBeenCalledTimes(1);
  });
  it("keeps the payment available for correction after an invalid PIN", async () => {
    mocks.api.mockRejectedValue(
      new Error("That PIN is incorrect. Please try again."),
    );
    const user = userEvent.setup();
    render(<PaymentFlow kind="topup" onClose={vi.fn()} />);
    await user.type(screen.getByLabelText("Amount (GHS)"), "10");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await user.type(screen.getByLabelText("Payment PIN"), "0000");
    await user.click(screen.getByRole("button", { name: "Add demo funds" }));
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "That PIN is incorrect. Please try again.",
    );
    expect(screen.getByLabelText("Payment PIN")).toHaveProperty("value", "");
    expect(screen.getByRole("button", { name: "Edit details" })).toBeTruthy();
  });
  it("refuses insufficient funds before asking for payment confirmation", async () => {
    const user = userEvent.setup();
    render(<PaymentFlow kind="transfer" onClose={vi.fn()} />);
    await user.type(
      screen.getByLabelText("Recipient phone or account"),
      "0201234567",
    );
    await user.type(screen.getByLabelText("Amount (GHS)"), "9999");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "Your balance is too low. Choose a smaller amount or top up.",
    );
    expect(mocks.api).not.toHaveBeenCalled();
  });
});
