import { describe, it, expect } from "vitest";
import {
  adminToOrganizerPath,
  isAdminCreateEventWizardPath,
  organizerToAdminPath,
} from "@/lib/adminPathPresentation";

describe("wizard de criação no admin", () => {
  it("espelha as rotas do organizador e volta", () => {
    expect(organizerToAdminPath("/organizer/events/new/tickets?x=1")).toBe("/admin/events/new/tickets?x=1");
    expect(organizerToAdminPath("/organizer/login")).toBe("/admin/login");
    expect(adminToOrganizerPath("/admin/events/new/banner")).toBe("/organizer/events/new/banner");
  });

  it("não mexe em outros caminhos", () => {
    expect(organizerToAdminPath("/admin/events")).toBe("/admin/events");
    expect(organizerToAdminPath("/organizers")).toBe("/organizers");
  });

  it("reconhece só as rotas do wizard", () => {
    expect(isAdminCreateEventWizardPath("/admin/events/new")).toBe(true);
    expect(isAdminCreateEventWizardPath("/admin/events/new/information")).toBe(true);
    expect(isAdminCreateEventWizardPath("/admin/events/newton/edit")).toBe(false);
    expect(isAdminCreateEventWizardPath("/organizer/events/new")).toBe(false);
  });
});
