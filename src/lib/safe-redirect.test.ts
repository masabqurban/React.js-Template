import { safeRedirectPath } from "./safe-redirect";

describe("safeRedirectPath", () => {
  it("allows same-origin paths", () => {
    expect(safeRedirectPath("/users?page=2")).toBe("/users?page=2");
    expect(safeRedirectPath("/users?q=ada#profile")).toBe(
      "/users?q=ada#profile",
    );
  });

  it.each([
    ["missing", undefined],
    ["empty string", ""],
    ["absolute URL", "https://evil.example"],
    ["protocol-relative URL", "//evil.example"],
    ["backslash trick", "/\\evil.example"],
    ["nested backslash", "/users\\evil"],
    ["control character (newline)", "/\nevil.example"],
    ["control character (tab)", "/\t//evil.example"],
    ["control character (null byte)", "/users\u0000"],
    ["relative path", "users"],
    ["javascript scheme", "javascript:alert(1)"],
    ["login path", "/login"],
    ["login path with query", "/login?redirect=%2Fusers"],
    ["login subpath", "/login/"],
  ])("falls back for a %s", (_label, value) => {
    expect(safeRedirectPath(value)).toBe("/");
  });
});
