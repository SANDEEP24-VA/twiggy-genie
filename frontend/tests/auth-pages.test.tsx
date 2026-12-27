import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import LoginPage from "@/app/login/page";
import SignupPage from "@/app/signup/page";
import EvalAccessPage from "@/app/eval/page";
import ProfilePage from "@/app/profile/page";
import { ToastProvider } from "@/components/ui/Toast";

const pushMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
  usePathname: () => "/",
}));

function renderWithToast(ui: React.ReactElement) {
  return render(<ToastProvider>{ui}</ToastProvider>);
}

describe("M6.1 Auth, Eval & Profile UI", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    pushMock.mockReset();
  });

  it("renders login form and submits credentials", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ authenticated: true }), { status: 200 })
    );
    renderWithToast(<LoginPage />);

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: "alice@example.com" } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: "StrongPassword123!" } });
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => expect(fetchSpy).toHaveBeenCalledWith("/api/session/login", expect.anything()));
    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/profile"));
  });

  it("renders signup form cleanly for mobile/desktop", () => {
    renderWithToast(<SignupPage />);
    expect(screen.getByLabelText(/full name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/dietary preference/i)).toBeInTheDocument();
  });

  it("eval access page requires no email/password and does not auto-request on mount", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ authenticated: true, is_eval: true }), { status: 200 })
    );
    renderWithToast(<EvalAccessPage />);
    expect(screen.queryByLabelText(/email/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/password/i)).not.toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /start fresh eval session/i }));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledWith("/api/session/eval", expect.anything()));
  });

  it("profile page reads GET /api/proxy/me and updates via PATCH /api/proxy/me", async () => {
    const mockMe = {
      user_id: "u1",
      email: "alice@example.com",
      is_eval: false,
      name: "Alice",
      delivery_address: "100ft Rd",
      delivery_lat: null,
      delivery_lng: null,
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      default_budget: 500,
    };
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify(mockMe), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ...mockMe, diet: "jain" }), { status: 200 })
      );

    renderWithToast(<ProfilePage />);
    await waitFor(() => expect(screen.getByDisplayValue("Alice")).toBeInTheDocument());
    expect(screen.getByText(/kitchen cross-contact is not guaranteed/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/dietary preference/i), { target: { value: "jain" } });
    fireEvent.click(screen.getByRole("button", { name: /save profile/i }));

    await waitFor(() =>
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/proxy/me",
        expect.objectContaining({ method: "PATCH" })
      )
    );
  });
});
