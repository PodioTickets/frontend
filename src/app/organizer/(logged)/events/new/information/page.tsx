"use client";

import { useEffect, useRef, useState } from "react";
import { useOrganizerNavigate } from "@/hooks/useOrganizerNavigate";
import { useAuth } from "@/hooks/useAuth";
import { organizerService } from "@/services";
import { useWizardAuth } from "@/hooks/useWizardAuth";
import { useCreateEvent } from "@/contexts/CreateEventContext";
import { Button } from "@/components/Button";
import { WizardStepLayout } from "@/components/Organizer/WizardStepLayout";
import { InformationForm } from "@/components/Organizer/InformationForm";
import toast from "react-hot-toast";
import { organizerNewEventClientPage } from "@/lib/organizerAudit";
import {
  clearRegulationPdfDraft,
  loadRegulationPdfDraft,
} from "@/lib/createEventWizardPersistence";
import { buildCreateEventBodyFromForm, createEventFromForm } from "@/lib/createEventDraftSync";
import { hasValidCoordinates } from "@/utils/googleMapsGeo";
import { useOrganizerPermissions } from "@/contexts/OrganizerPermissionsContext";
import { useOrganizerHref } from "@/hooks/useOrganizerHref";
import { useIsAdminCreateEventWizard } from "@/hooks/useIsAdminCreateEventWizard";
import { wouldRegistrationEndBeforeStart, REGISTRATION_END_BEFORE_START_TOAST, isRegistrationStartNotBeforeEvent, REGISTRATION_START_NOT_BEFORE_EVENT_TOAST } from "@/utils/registrationPeriod";
import { getFriendlyBackendError, isDuplicateEventNameError, DUPLICATE_EVENT_NAME_MESSAGE } from "@/lib/backendErrorMessage";

export default function InformacoesPage() {
  const orgNav = useOrganizerNavigate();
  const toHref = useOrganizerHref();
  const isAdminWizard = useIsAdminCreateEventWizard();
  const { isAuthenticated } = useAuth();
  const { formData, updateFormData, errors, setErrors } = useCreateEvent();
  const { hasPermission, loading: permissionsLoading } = useOrganizerPermissions();
  const { authChecked } = useWizardAuth();
  const [loading, setLoading] = useState(false);
  const [hasLocalRegulationDraft, setHasLocalRegulationDraft] = useState(false);
  // Single-flight da checagem de nome: respostas obsoletas são descartadas.
  const nameCheckSeq = useRef(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setHasLocalRegulationDraft(!!loadRegulationPdfDraft());
  }, [formData.regulationUrl, formData.createdEventId]);

  useEffect(() => {
    if (authChecked && !isAuthenticated) {
      orgNav.push("/organizer/login");
    }
  }, [authChecked, isAuthenticated, orgNav]);

  if (!authChecked || permissionsLoading) return null;

  if (!hasPermission("create_event")) {
    orgNav.replace("/organizer/events");
    return null;
  }

  // Local do evento agora vem 100% do mapa (endereço derivado). Exige só a
  // seleção (coordenadas) — eventos legados com o link antigo seguem válidos.
  const hasLocation =
    hasValidCoordinates(formData.latitude, formData.longitude) ||
    !!formData.googleMapsLink?.trim();
  const canSave =
    !!formData.name?.trim() &&
    !!formData.eventDate &&
    !!formData.registrationStartDate?.trim() &&
    !!formData.registrationEndDate?.trim() &&
    !!formData.maxParticipants?.toString().trim() &&
    Number(formData.maxParticipants) >= 1 &&
    hasLocation &&
    !!formData.contactEmail?.trim();

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!formData.name.trim()) newErrors.name = "Nome do evento é obrigatório";
    if (!formData.eventDate) newErrors.eventDate = "Data do evento é obrigatória";
    if (!formData.registrationStartDate?.trim()) {
      newErrors.registrationStartDate = "Data de início das inscrições é obrigatória";
    } else if (isRegistrationStartNotBeforeEvent(formData.registrationStartDate, formData.registrationStartTime, formData.eventDate)) {
      // Início das inscrições deve ser ANTES da data do evento.
      newErrors.registrationStartDate = REGISTRATION_START_NOT_BEFORE_EVENT_TOAST;
    }
    if (!formData.registrationEndDate?.trim()) newErrors.registrationEndDate = "Data de encerramento das inscrições é obrigatória";
    if (wouldRegistrationEndBeforeStart(formData)) newErrors.registrationPeriod = REGISTRATION_END_BEFORE_START_TOAST;
    if (!formData.maxParticipants?.toString().trim()) {
      newErrors.maxParticipants = "Vagas do evento é obrigatório";
    } else if (Number(formData.maxParticipants) < 1) {
      newErrors.maxParticipants = "As vagas do evento devem ser ao menos 1.";
    }
    if (
      !hasValidCoordinates(formData.latitude, formData.longitude) &&
      !formData.googleMapsLink?.trim()
    ) {
      newErrors.mapLocation = "Selecione o local do evento no mapa";
    }
    if (!formData.contactEmail?.trim()) {
      newErrors.contactEmail = "Email de atendimento é obrigatório";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.contactEmail.trim())) {
      newErrors.contactEmail = "Email inválido";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  /**
   * Checagem AO VIVO de "nome já usado" (regra name-only por organização). Seta
   * `errors.name` quando indisponível e limpa APENAS o erro de duplicado quando
   * volta a ficar livre (não pisa em "obrigatório" etc.). Na edição, exclui o
   * próprio evento. Falha de rede/indisponibilidade → assume disponível (o submit
   * revalida no backend). Retorna se o nome está disponível.
   */
  const ensureEventNameAvailable = async (rawName: string): Promise<boolean> => {
    const name = rawName.trim();
    if (!name) return true; // vazio → tratado pela validação de obrigatório
    // O endpoint consulta a organização do USUÁRIO logado; no admin seria a errada.
    // Lá a duplicidade é acusada pelo próprio save.
    if (isAdminWizard) return true;
    const seq = ++nameCheckSeq.current;
    const available = await organizerService.checkEventNameAvailability(
      name,
      formData.createdEventId || undefined,
    );
    if (seq !== nameCheckSeq.current) return available; // resposta obsoleta
    setErrors((prev) =>
      !available
        ? { ...prev, name: DUPLICATE_EVENT_NAME_MESSAGE }
        : prev.name === DUPLICATE_EVENT_NAME_MESSAGE
          ? { ...prev, name: "" }
          : prev,
    );
    return available;
  };

  const handleNameBlur = (name: string) => {
    void ensureEventNameAvailable(name);
  };

  const handleSubmit = async (_e: React.FormEvent, resolvedPdfUrl: string | null) => {
    if (!validateForm()) {
      toast.error("Por favor, corrija os erros no formulário");
      return;
    }
    // Gate final antes de gravar (o backend também enforce; isto evita ida à API
    // e já mostra o erro no input do nome).
    if (!(await ensureEventNameAvailable(formData.name))) {
      toast.error(DUPLICATE_EVENT_NAME_MESSAGE);
      return;
    }
    setLoading(true);
    try {
      const regForBody = resolvedPdfUrl?.trim() && !resolvedPdfUrl.startsWith("data:") ? resolvedPdfUrl.trim() : null;
      const eventBody = buildCreateEventBodyFromForm(formData, regForBody);

      if (formData.createdEventId) {
        await organizerService.updateEvent(
          formData.createdEventId,
          eventBody as never,
          { clientPage: organizerNewEventClientPage("information") },
        );
        if (resolvedPdfUrl) updateFormData({ regulationUrl: resolvedPdfUrl });
        toast.success("Informações salvas com sucesso!");
        orgNav.push("/organizer/events/new/banner");
        return;
      }

      const createdEvent = await createEventFromForm(formData, eventBody);
      const newEventId = createdEvent.id;
      updateFormData({ createdEventId: newEventId });
      if (resolvedPdfUrl) {
        updateFormData({ regulationUrl: resolvedPdfUrl });
        await organizerService.updateEvent(newEventId, { regulationUrl: resolvedPdfUrl } as never, { clientPage: organizerNewEventClientPage("information") });
      }
      clearRegulationPdfDraft();
      toast.success("Rascunho salvo!");
      orgNav.push("/organizer/events/new/banner");
    } catch (error) {
      const friendly = getFriendlyBackendError(error, "Erro ao salvar evento");
      // Nome+data duplicados: além do toast, destaca o erro no input do nome
      // (mesmo padrão `errors.name` das validações client-side; limpa on change).
      if (isDuplicateEventNameError(error)) {
        setErrors((prev) => ({ ...prev, name: friendly }));
      }
      toast.error(friendly);
    } finally {
      setLoading(false);
    }
  };

  const eventsListHref = toHref("/organizer/events");

  return (
    <WizardStepLayout
      title="Criar evento"
      backHref={eventsListHref}
      stickyMobileHeader
      description="Comece pelo básico. Defina nome, data, local e as imagens principais. Você poderá ajustar os detalhes depois."
      className="bg-gray-2 flex-1 pb-28 md:pb-44 px-4 md:px-[124px] mt-0 pt-0 md:mt-10 min-w-0"
      maxWidth="max-w-[1060px]"
      actions={
        <>
          <Button
            form="create-event-information-form"
            type="submit"
            disabled={loading}
            className="hidden h-[52px] px-11 text-xl font-bold font-manrope md:block"
          >
            {loading ? "Salvando..." : "Próxima etapa"}
          </Button>
          <Button
            form="create-event-information-form"
            type="submit"
            disabled={loading}
            className="h-12 w-full text-base font-bold font-manrope md:hidden"
          >
            {loading ? "Salvando..." : "Próxima etapa"}
          </Button>
        </>
      }
    >
      <p className="md:hidden text-sm text-gray-11 font-family-dm-sans leading-[1.4]">
        Comece pelo básico. Defina nome, data, local e as imagens principais. Você poderá ajustar os detalhes depois.
      </p>

      <InformationForm
        formId="create-event-information-form"
        values={formData}
        onChange={updateFormData}
        errors={errors}
        onErrorsChange={setErrors}
        onNameBlur={handleNameBlur}
        onSubmit={handleSubmit}
        loading={loading}
        enableIpLocationDefault
        hasLocalRegulationDraft={hasLocalRegulationDraft}
        onClearLocalRegulationDraft={() => {
          clearRegulationPdfDraft();
          setHasLocalRegulationDraft(false);
        }}
      />
    </WizardStepLayout>
  );
}
