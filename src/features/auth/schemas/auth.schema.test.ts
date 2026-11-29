import { loginSchema, profileSchema } from "./auth.schema";

describe("auth schemas", () => {
  it("trims and lowercases padded email addresses in loginSchema", () => {
    const parsed = loginSchema.parse({
      email: " demo@example.com ",
      password: "password123",
    });
    expect(parsed.email).toBe("demo@example.com");

    const upper = loginSchema.parse({
      email: "  Demo@Example.COM  ",
      password: "password123",
    });
    expect(upper.email).toBe("demo@example.com");
  });

  it("keeps the exact email error message in loginSchema", () => {
    const result = loginSchema.safeParse({
      email: " not-an-email ",
      password: "password123",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe(
        "Enter a valid email address.",
      );
    }
  });

  it("trims and lowercases padded email addresses in profileSchema", () => {
    const parsed = profileSchema.parse({
      name: "  Demo Admin  ",
      email: " demo@example.com ",
    });
    expect(parsed).toEqual({
      name: "Demo Admin",
      email: "demo@example.com",
    });
  });

  it("keeps the exact email error message in profileSchema", () => {
    const result = profileSchema.safeParse({
      name: "Demo Admin",
      email: "   ",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe(
        "Enter a valid email address.",
      );
    }
  });
});
