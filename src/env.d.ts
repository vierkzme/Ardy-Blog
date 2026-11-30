/// <reference types="astro/client" />

declare namespace App {
  interface AuthenticatedUser {
    id: number;
    username: string;
  }

  interface Locals {
    user: AuthenticatedUser | null;
    sessionId: string | null;
    cspNonce: string;
  }
}
