"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { createSessionCookie, deleteSessionCookie } from "@/lib/dal";
import { loginSchema, signupSchema } from "@/lib/definitions";

export type AuthActionResult = { error: string } | undefined;

const GENERIC_AUTH_ERROR = "Wrong email or password.";

export async function signupAction(formData: FormData): Promise<AuthActionResult> {
  const parsed = signupSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    name: formData.get("name") || undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const { email, password, name } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return { error: "An account with that email already exists." };
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: { email, passwordHash, name: name ?? null },
    select: { id: true, email: true },
  });

  await createSessionCookie(user.id, user.email);
  redirect("/builder");
}

export async function loginAction(formData: FormData): Promise<AuthActionResult> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: GENERIC_AUTH_ERROR };
  }

  const { email, password } = parsed.data;
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return { error: GENERIC_AUTH_ERROR };
  }

  const match = await bcrypt.compare(password, user.passwordHash);
  if (!match) {
    return { error: GENERIC_AUTH_ERROR };
  }

  await createSessionCookie(user.id, user.email);

  const returnToRaw = formData.get("returnTo");
  const returnTo = typeof returnToRaw === "string" && returnToRaw.startsWith("/") ? returnToRaw : "/builder";
  redirect(returnTo);
}

export async function logoutAction(): Promise<void> {
  await deleteSessionCookie();
  redirect("/login");
}
