import { userFormSchema } from "./user.schema";

describe("userFormSchema", () => {
  it("trims and lowercases padded email addresses", () => {
    const parsed = userFormSchema.parse({
      name: "  Grace Hopper  ",
      email: " demo@example.com ",
      role: "editor",
      status: "active",
    });
    expect(parsed).toEqual({
      name: "Grace Hopper",
      email: "demo@example.com",
      role: "editor",
      status: "active",
    });
  });

  it("keeps the exact email error message", () => {
    const result = userFormSchema.safeParse({
      name: "Grace Hopper",
      email: " invalid@ ",
      role: "editor",
      status: "active",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe(
        "Enter a valid email address.",
      );
    }
  });
});
