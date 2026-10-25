import { isAdmin } from "@/lib/auth";
import DriveClient from "../drive/DriveClient";
import Login from "./LoginClient";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  if (!(await isAdmin())) return <Login />;
  return <DriveClient />;
}
