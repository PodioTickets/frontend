"use client";

import { TicketCategoryCard } from "./TicketCategoryCard";
import { AutoCouponBanner } from "./AutoCouponBadges";
import { autoCouponDisplay } from "@/lib/autoCouponBadges";
import { hasDisplayableDistance } from "@/utils/checkoutModalityDisplay";
import { EventInfo } from "./EventInfo";
import type { Event } from "@/interfaces/event";
import { Fragment } from "react/jsx-runtime";
import { useMemo } from "react";
import { useCheckout } from "@/contexts/CheckoutContext";
import { useCheckoutTimer } from "@/contexts/CheckoutTimerContext";
import { useCheckoutReservation } from "@/hooks/useCheckoutReservation";
import { useQuery } from "@tanstack/react-query";
import { useTickets } from "@/hooks/useTickets";
import { useTicketCategories } from "@/hooks/useTicketCategories";
import { Loading } from "../Loading";
import { ArrowButton } from "../ArrowButton";
import { MobileSummaryBar } from "./MobileSummaryBar";
import type { Ticket } from "@/hooks/useTickets";
import { parseEventKitSelectionDisplay } from "@/lib/eventKitSelectionDisplay";
import { ticketUnitPriceForPrePaymentCents } from "@/lib/orderAutoCouponDisplay";
import {
  computeLinkCouponTicketDiscount,
  computeTicketPricingWithCoupon,
  computeTicketPricingWithDiscount,
  computeVoucherTicketsDiscount,
  couponConditionsMet,
  couponCoversAnySelected,
  couponPreviewToOrderCoupon,
  formatCouponLineLabel,
  formatVoucherLineLabel,
  normalizeCouponAppliesTo,
  stackedManualDiscount,
} from "@/lib/orderCouponDiscount";
import type { CouponPreviewResult } from "@/lib/orderCouponDiscount";
import { useAuth } from "@/hooks/useAuth";
import { useLoginModal } from "@/stores/modalStore";
import { usePendingCouponSnapshot } from "@/hooks/usePendingCoupon";
import { useCouponPreview } from "@/hooks/useCouponPreview";
import { useAgeCouponEligibility } from "@/hooks/useAgeCouponEligibility";
import { computeAgeCouponTicketDiscount, formatAgeCouponLineLabel } from "@/lib/ageCoupon";
import {
  autoDiscountOnTickets,
  combineQuantityCoupons,
  pickBestAutoCoupon,
  quantityCouponCandidates,
  quantityCouponCardPreview,
  quantityCouponForTicket,
  selectQuantityCoupons,
  stackableQuantityCoupons,
} from "@/lib/quantityCoupon";
import { useT } from "@/i18n/client";

interface ModalitiesStepProps {
  event: Event;
  onNext: () => void;
  /** Voltar pra página do evento — espelha o botão dos demais steps do checkout. */
  onBack?: () => void;
  isSubmitting?: boolean;
  /** Preview do organizador: desabilita o botão "Próximo" (não há fluxo real). */
  disableNext?: boolean;
}

export function ModalitiesStep({ event, onNext, onBack, isSubmitting = false, disableNext = false }: ModalitiesStepProps) {
  const t = useT("checkout");
  const { raceQuantities } = useCheckout();
  const { isAuthenticated } = useAuth();
  const { openLoginModal } = useLoginModal();
  const pendingCoupon = usePendingCouponSnapshot();
  const { data: couponPreview } = useCouponPreview(event?.id, pendingCoupon);
  // Preview pode ser cupom (percentual/fixo) ou voucher (100% OFF por ticket).
  const couponData = couponPreview?.kind === "coupon" ? couponPreview : null;
  const voucherData = couponPreview?.kind === "voucher" ? couponPreview : null;
  /* Sufixo "(X% OFF)" — só pra cupons PERCENTAGE válidos. */
  const couponPercentSuffix =
    couponData && couponData.type === "PERCENTAGE" && couponData.value > 0
      ? ` (${couponData.value}% OFF)`
      : "";

  const handleNext = () => {
    if (!isAuthenticated) {
      openLoginModal();
      return;
    }
    onNext();
  };
  const eventId = event?.id;

  // Elegibilidade do cupom automático de idade (e idade na data do evento pro
  // badge de limite). Só pra logado — anônimo não tem idade pra avaliar.
  const { data: ageEligibility } = useAgeCouponEligibility(eventId, isAuthenticated);
  const userAge = ageEligibility?.age ?? null;

  // Buscar tickets e categorias do servidor
  const { tickets, loading: ticketsLoading } = useTickets(eventId, !!eventId, false, true);
  const { categories, loading: categoriesLoading } = useTicketCategories(eventId, !!eventId);

  const loading = ticketsLoading || categoriesLoading;

  const kitSelectionDisplay = useMemo(
    () => parseEventKitSelectionDisplay(event.kitSelectionDisplay),
    [event.kitSelectionDisplay]
  );

  // Separar tickets com categoria dos avulsos
  const { categorizedTickets, uncategorizedTickets } = useMemo(() => {
    const categorized: Array<{
      id: string;
      name: string;
      description?: string;
      tickets: Ticket[];
    }> = [];
    const uncategorized: Ticket[] = [];

    // Mapear categorias por ID
    const categoryMap = new Map(categories.map((cat) => [cat.id, cat.name]));

    // Agrupar tickets por categoria
    const ticketsByCategory: Record<string, Ticket[]> = {};
    tickets.forEach((ticket) => {
      const categoryId = ticket.groupId;
      if (categoryId && categoryMap.has(categoryId)) {
        // Ticket tem categoria válida
        if (!ticketsByCategory[categoryId]) {
          ticketsByCategory[categoryId] = [];
        }
        ticketsByCategory[categoryId].push(ticket);
      } else {
        // Ticket sem categoria (avulso)
        uncategorized.push(ticket);
      }
    });

    // Processar categorias com tickets
    categories.forEach((category) => {
      const categoryTickets = ticketsByCategory[category.id] || [];
      if (categoryTickets.length > 0) {
        categorized.push({
          id: category.id,
          name: category.name,
          description: category.description,
          tickets: categoryTickets.filter((ticket) => {
            try {
              const price = parseFloat(ticket.price.replace(/[^\d,]/g, "").replace(",", "."));
              return !isNaN(price) && price >= 0;
            } catch {
              return false;
            }
          }),
        });
      }
    });

    // Filtrar tickets avulsos válidos
    const validUncategorized = uncategorized.filter((ticket) => {
      try {
        const price = parseFloat(ticket.price.replace(/[^\d,]/g, "").replace(",", "."));
        return !isNaN(price) && price >= 0;
      } catch {
        return false;
      }
    });

    return {
      categorizedTickets: categorized,
      uncategorizedTickets: validUncategorized,
    };
  }, [tickets, categories]);

  // ---- Order autoritativa (quando existe) ----------------------------------
  // Esta é a primeira etapa do checkout — a `order` só existe quando o usuário
  // já tinha uma reserva ativa em sessão anterior (orderId persistido em
  // localStorage). Quando existe, usamos o `finalUnitPrice` do backend para
  // o preço unitário do ticket; quando não, parsing local do `ticket.price`.
  // O total geral continua sendo cálculo local pois depende da seleção atual
  // de quantidades, que ainda não foi enviada via `reserveOrder`.
  const { orderId, currentOrder: timerCurrentOrder } = useCheckoutTimer();
  const { getOrder } = useCheckoutReservation();
  const { data: orderData } = useQuery({
    queryKey: ["checkout-order", orderId],
    queryFn: async () => (orderId ? getOrder(orderId) : null),
    enabled: !!orderId,
    // Checkout exige 100% server-driven: nada de cache.
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
  });

  const orderTicketPriceById = useMemo(() => {
    const m = new Map<string, number>();
    orderData?.tickets.forEach((t) => {
      // Pré-pagamento: ignora cupons automáticos (QUANTITY/AGE) — o desconto
      // só deve aparecer no resumo da PaymentStep.
      const cents = ticketUnitPriceForPrePaymentCents(t, orderData?.coupon);
      m.set(t.ticketId, cents / 100);
    });
    return m;
  }, [orderData]);

  const getTicketPrice = (ticket: Ticket): number => {
    const fromOrder = orderTicketPriceById.get(ticket.id);
    if (typeof fromOrder === "number") return fromOrder;
    try {
      return parseFloat(ticket.price.replace(/[^\d,]/g, "").replace(",", "."));
    } catch {
      return 0;
    }
  };

  const { totalParticipants, totalPrice } = useMemo(() => {
    let participants = 0;
    let total = 0;

    // Tickets com categoria
    categorizedTickets.forEach((category) => {
      category.tickets.forEach((ticket) => {
        const quantity = raceQuantities[ticket.id] || 0;
        if (quantity > 0) {
          participants += quantity;
          total += getTicketPrice(ticket) * quantity;
        }
      });
    });

    // Tickets avulsos
    uncategorizedTickets.forEach((ticket) => {
      const quantity = raceQuantities[ticket.id] || 0;
      if (quantity > 0) {
        participants += quantity;
        total += getTicketPrice(ticket) * quantity;
      }
    });

    return { totalParticipants: participants, totalPrice: total };
  }, [raceQuantities, categorizedTickets, uncategorizedTickets]);

  // Cupom DISCOUNT "selecionado" nesta etapa: aplicado na reserva
  // (`timerCurrentOrder`/`orderData`) OU em preview vindo do link `?coupon=`
  // (`couponPreview`). Cupons automáticos (QUANTITY/AGE) são ignorados aqui — o
  // desconto deles só é revelado no pagamento.
  // Cupom REAL já aplicado na order (não o preview do link). Cupom manual (DISCOUNT) só
  // vale com o link na URL: entrando sem `?cupom=`, o de uma visita anterior não aparece
  // aqui e o `handleNext` de /ingressos o tira do pedido (regra do usuário, 11/11).
  const rawOrderCoupon = timerCurrentOrder?.coupon ?? orderData?.coupon ?? null;
  const orderCoupon = rawOrderCoupon?.couponType === "DISCOUNT" && !pendingCoupon ? null : rawOrderCoupon;
  const appliedCoupon = useMemo(
    () => orderCoupon ?? couponPreviewToOrderCoupon(couponData, pendingCoupon),
    [orderCoupon, couponData, pendingCoupon],
  );

  // Voucher pode vir do link (`?voucher=`, preview) OU já estar aplicado na
  // order de uma reserva anterior. Sem considerar a order, voltar pra /ingressos
  // sem o param escondia a linha do voucher e o desconto. Voucher e cupom são
  // mutuamente exclusivos; o voucher tem prioridade aqui.
  const orderVoucher = timerCurrentOrder?.voucher ?? orderData?.voucher ?? null;
  // Voucher e cupom são exclusivos: voucher da ORDER sempre vale; voucher de LINK só
  // vale se a order ainda não tem um cupom real — senão o display do voucher sobreporia
  // o cupom autoritativo que o backend vai cobrar.
  const useVoucher = !!orderVoucher || (!!voucherData && !orderCoupon);

  // Ingressos selecionados (id/preço/qtd) — base do voucher e do cupom de idade.
  // Sem `useMemo` de propósito: o React Compiler memoiza, e manter manual aqui
  // conflita com a inferência de `getTicketPrice` (preserve-manual-memoization).
  const selectedTickets: Array<{ id: string; price: number; quantity: number }> = [];
  categorizedTickets.forEach((category) => {
    category.tickets.forEach((ticket) => {
      const quantity = raceQuantities[ticket.id] || 0;
      if (quantity > 0) selectedTickets.push({ id: ticket.id, price: getTicketPrice(ticket), quantity });
    });
  });
  uncategorizedTickets.forEach((ticket) => {
    const quantity = raceQuantities[ticket.id] || 0;
    if (quantity > 0) selectedTickets.push({ id: ticket.id, price: getTicketPrice(ticket), quantity });
  });

  // Desconto autoritativo do voucher já aplicado na order (centavos → reais).
  const orderVoucherDiscount = orderVoucher
    ? (orderData?.pricing?.voucherDiscount ??
      timerCurrentOrder?.pricing?.voucherDiscount ??
      0) / 100
    : 0;
  // Desconto do voucher: do preview do link calcula client-side (1 unidade de
  // maior valor entre os selecionados); da order usa o valor autoritativo.
  const voucherDiscount = voucherData
    ? computeVoucherTicketsDiscount(voucherData.appliesTo, selectedTickets)
    : orderVoucherDiscount;

  // Ingresso "vencedor" do voucher de LINK: o de MAIOR valor entre os elegíveis
  // (selecionados; se nada selecionado ainda, o de maior valor da lista). Só ele
  // é zerado no card — sem isso, com voucher cobrindo vários ingressos, TODOS os
  // cards mostravam R$ 0,00 enquanto o resumo descontava só 1. Plain (sem
  // useMemo) igual `selectedTickets`, pra não conflitar com o React Compiler.
  let voucherFreeTicketId: string | null = null;
  if (voucherData?.appliesTo?.length && !orderCoupon) {
    const set = new Set(voucherData.appliesTo);
    const candidates: Array<{ id: string; price: number; qty: number }> = [];
    categorizedTickets.forEach((c) =>
      c.tickets.forEach((t) => {
        if (set.has(t.id))
          candidates.push({ id: t.id, price: getTicketPrice(t), qty: raceQuantities[t.id] || 0 });
      }),
    );
    uncategorizedTickets.forEach((t) => {
      if (set.has(t.id))
        candidates.push({ id: t.id, price: getTicketPrice(t), qty: raceQuantities[t.id] || 0 });
    });
    if (candidates.length > 0) {
      const selectedPool = candidates.filter((t) => t.qty > 0);
      const pool = selectedPool.length > 0 ? selectedPool : candidates;
      voucherFreeTicketId = pool.reduce((best, t) => (t.price > best.price ? t : best)).id;
    }
  }

  // Cupom de LINK manual (`?cupom=`, preview): respeita appliesTo + minCartValue
  // + minQuantity. Cupom de link do tipo QUANTITY/AGE não entra aqui — os
  // automáticos são calculados abaixo. Só quando ainda não há cupom REAL na order
  // (o backend já é autoritativo nesse caso, via finalUnitPrice).
  const isAutoLinkCoupon =
    couponData?.couponType === "QUANTITY" || couponData?.couponType === "AGE";
  const useLinkCoupon = !!couponData && !isAutoLinkCoupon && !orderCoupon;
  const linkCouponDiscount = useLinkCoupon
    ? computeLinkCouponTicketDiscount(
      couponData,
      selectedTickets,
      totalPrice,
      totalParticipants,
    )
    : null;
  // Condições globais (valor/qtd mínimos) atendidas? Usado pra suprimir o
  // strike-through dos cards quando o desconto ainda não vale (mantém card e
  // resumo coerentes). `true` quando não há cupom de link gated.
  const linkCouponConditionsMet = useLinkCoupon
    ? couponConditionsMet(couponData, totalPrice, totalParticipants)
    : true;
  // Cupom de link cobre ALGUM ingresso selecionado? Se não (ticket fora do
  // `appliesTo`), o cupom não deve aparecer no resumo — espelha o voucher.
  const linkCouponCoversSelection = useLinkCoupon
    ? couponCoversAnySelected(couponData?.appliesTo, selectedTickets)
    : false;

  // Cupom DISCOUNT REAL já aplicado na order (reserva): também precisa respeitar
  // `appliesTo` — antes caía no `computeTicketPricingWithCoupon`, que descontava o
  // subtotal INTEIRO (inclusive ingressos não cobertos). Preços vêm cheios
  // (`unitPrice`), então recalculamos só sobre os elegíveis. Sem gating de min
  // (o backend já validou ao aplicar). Auto (QUANTITY/AGE) seguem no caminho antigo.
  const orderManualCouponDiscount =
    !useLinkCoupon && appliedCoupon?.couponType === "DISCOUNT"
      ? computeLinkCouponTicketDiscount(
        {
          type: appliedCoupon.type,
          value: appliedCoupon.value,
          appliesTo: normalizeCouponAppliesTo(appliedCoupon.appliesTo),
        },
        selectedTickets,
        totalPrice,
        totalParticipants,
      )
      : null;

  // Cupom AUTOMÁTICO de idade (elegibilidade do backend). Só entra quando não há
  // voucher nem cupom manual de link — esses são intenção explícita do usuário e
  // têm prioridade. O desconto respeita as condições do endpoint (appliesTo +
  // minCartValue) e some se a seleção não as atender.
  const hasManualCoupon = !!appliedCoupon && appliedCoupon.couponType === "DISCOUNT";
  // Desligado em 2026-10-14 (regra do usuário): o cupom de IDADE só vale depois que o
  // participante é preenchido em Informações (o backend aplica no PATCH /participants).
  // Prévia aqui pela idade do COMPRADOR mostrava um desconto que sumia na etapa seguinte.
  const ageCoupon = null as NonNullable<typeof ageEligibility>["appliedCoupon"];
  const ageDiscount = ageCoupon
    ? computeAgeCouponTicketDiscount(ageCoupon, selectedTickets, totalPrice)
    : 0;

  // Cupons AUTOMÁTICOS (idade × quantidade): vale o que MAIS desconta; empate → o já
  // aplicado no pedido, senão o 1º criado — mesma regra do backend. O de quantidade
  // aparece assim que a seleção cai na faixa min/max. Voucher e cupom manual/link vêm
  // antes (escolha do usuário).
  // Cupom manual: anunciado só depois de aplicado (link ou pedido), pois depende de código.
  const manualCoupon = appliedCoupon?.couponType === "DISCOUNT"
    ? {
      ...appliedCoupon,
      // Preview do link traz o escopo e as condições; o cupom do pedido, só o escopo.
      appliesTo: orderCoupon ? normalizeCouponAppliesTo(orderCoupon.appliesTo) : couponData?.appliesTo ?? null,
      minQuantity: orderCoupon ? null : couponData?.minQuantity,
      minCartValue: orderCoupon ? null : couponData?.minCartValue,
    }
    : null;
  // Cupom de código (link ou pedido) tira os de quantidade das
  // categorias dele (prévia e anúncios). Nas outras categorias o automático segue valendo.
  const quantityCoupons = stackableQuantityCoupons(
    ageEligibility?.quantityCoupons,
    manualCoupon,
    [
      ...categorizedTickets.flatMap((c) => c.tickets.map((ticket) => ({ id: ticket.id, categoryId: c.id }))),
      ...uncategorizedTickets.map((ticket) => ({ id: ticket.id })),
    ],
  );
  const quantityCandidates = quantityCouponCandidates(quantityCoupons, selectedTickets, totalPrice);
  const autoChoice =
    !useVoucher
      ? pickBestAutoCoupon(
        [
          ...(ageCoupon
            ? [{ id: ageCoupon.id, discount: ageDiscount, createdAt: ageCoupon.createdAt, quantity: null }]
            : []),
          ...quantityCandidates.map(
            (c) => ({ id: c.coupon.id, discount: c.discount, createdAt: c.coupon.createdAt, quantity: c }),
          ),
        ],
        orderCoupon?.id,
      )
      : null;
  // Cupons de ingressos diferentes não competem: valem juntos, cada um no próprio ingresso.
  const quantityAuto = autoChoice?.quantity
    ? combineQuantityCoupons(selectQuantityCoupons(quantityCandidates, orderCoupon?.id))
    : null;

  // Preview pros cards: desconta o preço de cada ingresso (strike-through) igual
  // ao cupom de link. Só quando `appliesTo: "all"` — pra um subconjunto de
  // modalidades o desconto por-card não é confiável (o resumo segue correto).
  const ageCouponPreview: CouponPreviewResult | null =
    ageCoupon && (ageCoupon.appliesTo == null || ageCoupon.appliesTo === "all")
      ? {
        kind: "coupon",
        code: "",
        value: ageCoupon.value,
        type: ageCoupon.type,
        couponType: "AGE",
        applyToProducts: ageCoupon.applyToProducts,
      }
      : null;
  // Strike-through dos cards = o cupom automático ESCOLHIDO. O de quantidade risca assim
  // que "aplica" (seleção na faixa), só nos ingressos do `appliesTo`.
  const autoCouponCardPreview = (ticketId: string): CouponPreviewResult | null => {
    if (!quantityAuto) return ageCouponPreview;
    const coupon = quantityCouponForTicket(quantityAuto.coupons, ticketId);
    return coupon ? quantityCouponCardPreview(coupon) : null;
  };
  // Anúncios de cupom automático (voucher é exclusivo → sem anúncios). Ingresso esgotado não
  // conta: não dá para comprar, então um cupom pode ser "geral" sem cobri-lo.
  const autoCouponOffers =
    !useVoucher
      ? autoCouponDisplay(
        [
          ...categorizedTickets.flatMap((c) => c.tickets.map((ticket) => ({ ticket, categoryId: c.id }))),
          ...uncategorizedTickets.map((ticket) => ({ ticket, categoryId: undefined })),
        ]
          .filter(({ ticket }) => ticket.activeBatch?.status !== "SOLD_OUT" && ticket.activeBatchStatus !== "SOLD_OUT")
          .map(({ ticket, categoryId }) => ({ id: ticket.id, price: getTicketPrice(ticket), ageLimit: ticket.ageLimit, categoryId })),
        quantityCoupons,
        ageEligibility?.ageCoupons,
        t,
        manualCoupon,
      )
      : null;
  const autoCouponsForBadges = autoCouponOffers?.byTicket ?? null;
  // Categoria com cupom anunciado (selo na categoria ou em algum ingresso) começa fechada,
  // mesmo sendo a 1ª (regra do usuário, 11/11). Com ingresso selecionado o card abre sozinho.
  // Cupom de código também fecha, mesmo sem o link (30/11): o back manda só os ingressos dele.
  const manualCouponTicketIds = ageEligibility?.manualCouponTicketIds ?? [];
  const categoryHasCouponOffer = (category: { id: string; tickets: Ticket[] }) =>
    !!autoCouponOffers?.byCategory[category.id] ||
    category.tickets.some((ticket) => !!autoCouponsForBadges?.[ticket.id] || manualCouponTicketIds.includes(ticket.id)) ||
    (manualCouponTicketIds.includes("all") && category.tickets.length > 0);

  // Acúmulo automático + manual (link ou da order): o manual incide sobre o valor já
  // descontado pelo automático, capado no subtotal — espelha o backend (autoritativo).
  const autoPreviewDiscount = quantityAuto ? quantityAuto.discount : ageCoupon ? ageDiscount : 0;
  // O rebase usa só o automático nos ingressos do manual (automático em outro ingresso não o reduz).
  const manualPreviewDiscount = stackedManualDiscount(
    linkCouponDiscount ?? orderManualCouponDiscount ?? 0,
    quantityAuto
      ? autoDiscountOnTickets(quantityAuto.coupons, selectedTickets, manualCoupon?.appliesTo ?? null)
      : autoPreviewDiscount,
    appliedCoupon,
  );
  const stackedPreview = hasManualCoupon || useLinkCoupon
    ? !useVoucher && autoPreviewDiscount > 0 && manualPreviewDiscount > 0
    : false;

  // Taxa de serviço + total calculados client-side com a MESMA regra do
  // SubscriptionStep (`/produtos`): a taxa incide sobre o subtotal JÁ
  // DESCONTADO pelo cupom/voucher. Sem desconto, recai sobre o subtotal cheio.
  const pricing = useMemo(
    () =>
      useVoucher
        ? computeTicketPricingWithDiscount(
          voucherDiscount,
          totalPrice,
          event.participantFeePercent ?? 0,
        )
        : stackedPreview
          ? computeTicketPricingWithDiscount(
            Math.min(totalPrice, autoPreviewDiscount + manualPreviewDiscount),
            totalPrice,
            event.participantFeePercent ?? 0,
          )
        : quantityAuto
          ? computeTicketPricingWithDiscount(
            quantityAuto.discount,
            totalPrice,
            event.participantFeePercent ?? 0,
          )
        : ageCoupon
          ? computeTicketPricingWithDiscount(
            ageDiscount,
            totalPrice,
            event.participantFeePercent ?? 0,
          )
          : linkCouponDiscount != null
            ? // Cupom de link manual: desconto JÁ filtrado por appliesTo + gated
            // por minCartValue/minQuantity. A taxa recai sobre o subtotal já
            // descontado, igual aos demais caminhos.
            computeTicketPricingWithDiscount(
              linkCouponDiscount,
              totalPrice,
              event.participantFeePercent ?? 0,
            )
            : orderManualCouponDiscount != null
              ? // Cupom DISCOUNT real da order: idem, mas appliesTo-aware (não
              // desconta mais o subtotal inteiro quando cobre só algumas modalidades).
              computeTicketPricingWithDiscount(
                orderManualCouponDiscount,
                totalPrice,
                event.participantFeePercent ?? 0,
              )
              : computeTicketPricingWithCoupon(
                appliedCoupon,
                totalPrice,
                event.participantFeePercent ?? 0,
              ),
    [useVoucher, voucherDiscount, stackedPreview, autoPreviewDiscount, manualPreviewDiscount, quantityAuto, ageCoupon, ageDiscount, linkCouponDiscount, orderManualCouponDiscount, appliedCoupon, totalPrice, event.participantFeePercent],
  );
  const serviceFee = pricing.serviceFee;
  const totalWithFee = pricing.total;
  const hasCouponLine = pricing.showCouponDiscount && pricing.couponDiscount > 0;
  // Label da linha de desconto: "Voucher CÓDIGO", "Cupom idade (X% OFF)" ou
  // "Cupom CÓDIGO (...)".
  const discountLineLabel = useVoucher
    ? formatVoucherLineLabel(voucherData?.code ?? orderVoucher?.code, t)
    : stackedPreview || (quantityAuto && quantityAuto.coupons.length > 1)
      ? t("discounts")
    : quantityAuto
      ? formatAgeCouponLineLabel(quantityAuto.coupon, t)
    : ageCoupon
      ? formatAgeCouponLineLabel(ageCoupon, t)
      : appliedCoupon
        ? formatCouponLineLabel(appliedCoupon, t)
        : "";
  // Cupom do link ainda sem desconto calculado ("ao continuar"). Voucher e cupom
  // de idade são calculados client-side, então não usam esse fallback.
  // "Ao continuar" (cupom pendente) só quando o cupom de link cobre a seleção —
  // ticket fora do `appliesTo` esconde o cupom por inteiro (paridade com voucher).
  // Gated no `couponData` (preview REAL do backend), não no código da URL: quando
  // o cupom está esgotado considerando vendas + reservas ativas, o preview vem
  // null → couponData null → a linha "Cupom X" some. (QUANTITY/AGE têm couponData
  // presente, então seguem aparecendo.)
  const couponPending =
    !!couponData && !voucherData && (!useLinkCoupon || linkCouponCoversSelection);

  // Agrupa ingressos para exibição
  const groupedTickets = useMemo(() => {
    const grouped: Array<{
      quantity: number;
      ticketName: string;
      categoryName?: string;
      distance: string;
      price: number;
      total: number;
    }> = [];

    // Tickets com categoria
    categorizedTickets.forEach((category) => {
      category.tickets.forEach((ticket) => {
        const quantity = raceQuantities[ticket.id] || 0;
        if (quantity > 0) {
          const distance = hasDisplayableDistance(ticket.distance) ? `${ticket.distance}${ticket.distanceUnit || "K"}` : "";
          grouped.push({
            quantity,
            ticketName: ticket.name,
            categoryName: category.name,
            distance,
            price: getTicketPrice(ticket),
            total: getTicketPrice(ticket) * quantity,
          });
        }
      });
    });

    // Tickets avulsos
    uncategorizedTickets.forEach((ticket) => {
      const quantity = raceQuantities[ticket.id] || 0;
      if (quantity > 0) {
        const distance = hasDisplayableDistance(ticket.distance) ? `${ticket.distance}${ticket.distanceUnit || "K"}` : "";
        grouped.push({
          quantity,
          ticketName: ticket.name,
          distance,
          price: getTicketPrice(ticket),
          total: getTicketPrice(ticket) * quantity,
        });
      }
    });

    return grouped;
  }, [raceQuantities, categorizedTickets, uncategorizedTickets]);

  if (loading) {
    return <Loading />;
  }

  return (
    <>
      {/* Mobile Layout */}
      <div className="w-full md:hidden pb-52 px-0">
        {/* Instruction Card */}
        <div className=" rounded-lg mb-4">
          <p className="text-sm text-gray-11">
            {t("selectTicketsHint")}
          </p>
        </div>

        {/* Categories List */}
        <div className="flex flex-col gap-4">
          {autoCouponOffers?.manualGeneral && <AutoCouponBanner offer={autoCouponOffers.manualGeneral} tooltipTrigger="click" />}
          {autoCouponOffers?.general && <AutoCouponBanner offer={autoCouponOffers.general} tooltipTrigger="click" />}
          {categorizedTickets.length > 0 || uncategorizedTickets.length > 0 ? (
            <>
              {uncategorizedTickets.map((ticket) => (
                <TicketCategoryCard
                  key={ticket.id}
                  tickets={[ticket]}
                  event={event}

                  kitSelectionDisplay={kitSelectionDisplay}
                  userAge={userAge}
                  couponPreviewOverride={autoCouponCardPreview}
                  autoCoupons={autoCouponsForBadges}
                  voucherFreeTicketId={voucherFreeTicketId}
                  couponConditionsMet={linkCouponConditionsMet}
                />
              ))}
              {categorizedTickets.map((category, index) => (
                <TicketCategoryCard
                  key={category.id}
                  categoryId={category.id}
                  categoryName={category.name}
                  categoryDescription={category.description}
                  categoryCoupon={autoCouponOffers?.byCategory[category.id]}
                  tickets={category.tickets}
                  index={index}
                  expandedByDefault={index === 0 && !categoryHasCouponOffer(category)}
                  event={event}

                  kitSelectionDisplay={kitSelectionDisplay}
                  userAge={userAge}
                  couponPreviewOverride={autoCouponCardPreview}
                  autoCoupons={autoCouponsForBadges}
                  voucherFreeTicketId={voucherFreeTicketId}
                  couponConditionsMet={linkCouponConditionsMet}
                />
              ))}
            </>
          ) : (
            <div className="w-full rounded-lg border border-gray-5 px-4 py-8 text-center ">
              <p className="text-gray-11">
                {t("noTicketsAvailable")}
              </p>
            </div>
          )}
        </div>

        {/* Barra de resumo fixa (mobile) — unificada entre os steps do checkout. */}
        {groupedTickets.length > 0 && (
          <MobileSummaryBar
            variant="full"
            eventName={event.name}
            totalParticipants={totalParticipants}
            tickets={groupedTickets.map((t) => ({
              categoryName: t.categoryName,
              name: t.ticketName,
              quantity: t.quantity,
              total: t.total,
            }))}
            subtotal={totalPrice}
            discount={
              hasCouponLine
                ? { label: discountLineLabel, amount: pricing.couponDiscount }
                : null
            }
            pendingDiscountLabel={
              couponPending ? `${t("couponNamed", { name: pendingCoupon ?? "" })}${couponPercentSuffix}` : null
            }
            serviceFee={serviceFee}
            total={totalWithFee}
            cta={{
              label: t("select"),
              onClick: handleNext,
              disabled: totalParticipants === 0 || disableNext,
              loading: isSubmitting,
            }}
          />
        )}
      </div>

      {/* Desktop Layout */}
      <div className="hidden md:block w-full">
        <div className="w-full">
          <div className="flex items-center gap-2">
            {onBack && (
              <button
                className="cursor-pointer rotate-180 size-8 flex items-center justify-center rounded-full border border-gray-6"
                onClick={onBack}
                aria-label={t("backToEventPage")}
              >
                <ArrowButton isOpen={false} />
              </button>
            )}
            <h1 className="text-2xl font-bold">{t("selectTicketsTitle")}</h1>
          </div>
          <p className="text-sm text-gray-11 mt-4">
            {t("selectTicketsHint")}
          </p>
        </div>

        <div className="w-full flex items-start gap-11 mt-6">
          <div className="flex-1 flex flex-col gap-6">
            {autoCouponOffers?.manualGeneral && <AutoCouponBanner offer={autoCouponOffers.manualGeneral} tooltipTrigger="hover" desktop />}
            {autoCouponOffers?.general && <AutoCouponBanner offer={autoCouponOffers.general} tooltipTrigger="hover" desktop />}
            {categorizedTickets.length > 0 || uncategorizedTickets.length > 0 ? (
              <>
                {uncategorizedTickets.map((ticket, index) => {
                  const isLast = index === uncategorizedTickets.length - 1;
                  return (
                    <Fragment key={ticket.id}>
                      <TicketCategoryCard
                        tickets={[ticket]}
                        event={event}

                        kitSelectionDisplay={kitSelectionDisplay}
                        userAge={userAge}
                        couponPreviewOverride={autoCouponCardPreview}
                        autoCoupons={autoCouponsForBadges}
                        voucherFreeTicketId={voucherFreeTicketId}
                        couponConditionsMet={linkCouponConditionsMet}
                      />
                      {!isLast && <div className="w-full h-px bg-gray-6" />}
                    </Fragment>
                  );
                })}

                {categorizedTickets.map((category, index) => {
                  const isLastCategory = index === categorizedTickets.length - 1;
                  return (
                    <Fragment key={category.id}>
                      <TicketCategoryCard
                        categoryId={category.id}
                        categoryName={category.name}
                        categoryDescription={category.description}
                        categoryCoupon={autoCouponOffers?.byCategory[category.id]}
                        tickets={category.tickets}
                        index={index}
                        expandedByDefault={index === 0 && !categoryHasCouponOffer(category)}
                        event={event}

                        kitSelectionDisplay={kitSelectionDisplay}
                        userAge={userAge}
                        couponPreviewOverride={autoCouponCardPreview}
                        autoCoupons={autoCouponsForBadges}
                        voucherFreeTicketId={voucherFreeTicketId}
                        couponConditionsMet={linkCouponConditionsMet}
                      />
                      {!isLastCategory && (
                        <div className="w-full h-px bg-gray-6" />
                      )}
                    </Fragment>
                  );
                })}
              </>
            ) : (
              <div className="w-full rounded-lg border border-gray-5 px-4 py-8 text-center">
                <p className="text-gray-11">
                  {t("noTicketsAvailable")}
                </p>
              </div>
            )}
          </div>
          <div className="w-[400px] shrink-0">
            <EventInfo
              event={event}
              onNext={handleNext}
              isSubmitting={isSubmitting}
              disableNext={disableNext}
              tickets={tickets}
              categorizedTickets={categorizedTickets}
              uncategorizedTickets={uncategorizedTickets}
              appliedCoupon={appliedCoupon}
              appliedVoucher={orderVoucher}
              voucherDiscountOverride={orderVoucherDiscount}
            />
          </div>
        </div>
      </div>
    </>
  );
}
