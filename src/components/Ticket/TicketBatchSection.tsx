"use client";

import { Button } from "@/components/Button";
import { DatePicker } from "@/components/DatePicker";
import { Input } from "@/components/Input";
import { Radio } from "@/components/Radio";
import { TimePicker } from "@/components/TimePicker";
import { Plus, Trash2 } from "lucide-react";
import type { Batch } from "./TicketForm.types";
import { findOverlappingBatchPeriod, parseLocalYmd } from "./TicketForm.utils";

interface TicketBatchSectionProps {
  batches: Batch[];
  /** Lote em venda agora (regra do back, como está salvo): recebe a tag "Em venda" se houver mais de um lote. */
  onSaleBatchId?: string | null;
  formErrors: Record<string, string>;
  /**
   * Data mínima de início de venda do lote (início das inscrições do evento).
   * Dias anteriores ficam desabilitados no calendário. `undefined` = sem trava
   * (evento ainda não carregado ou sem data de início).
   */
  saleStartMinDate?: Date;
  onAddBatch: () => void;
  onRemoveBatch: (batchId: string) => void;
  onBatchChange: (batchId: string, field: keyof Batch, value: string) => void;
  onBatchSalePeriodChange: (
    batchId: string,
    field: "startDate" | "startTime" | "endDate" | "endTime",
    value: string | undefined,
  ) => void;
  onClearFieldError: (field: string) => void;
  onSetFieldError: (field: string, message: string) => void;
}

export function TicketBatchSection({
  batches,
  onSaleBatchId,
  formErrors,
  saleStartMinDate,
  onAddBatch,
  onRemoveBatch,
  onBatchChange,
  onBatchSalePeriodChange,
  onClearFieldError,
  onSetFieldError,
}: TicketBatchSectionProps) {
  const overlap = findOverlappingBatchPeriod(batches);

  return (
    <div className="flex flex-col gap-6 bg-gray-3 border border-gray-6 rounded-xl p-4">
      <div className="flex flex-col gap-2">
        <h2 className="text-gray-12 text-lg font-semibold font-family-dm-sans leading-[1.1]">
          Lotes do ingresso
        </h2>
        <p className="text-gray-11 text-base font-family-dm-sans leading-[1.3]">
          Defina a quantidade, o período de venda e o valor de cada lote.
          Você pode criar vários lotes.
        </p>
      </div>

      {batches.map((batch, index) => {
        const sold = batch.quantitySold ?? 0;
        // `batch.quantity` é o TOTAL do lote (o que vai para a API); o campo mostra e edita só o
        // que resta. Assim uma venda feita com a tela aberta não altera o total ao salvar.
        // Vale também para lote encerrado: forçar 0 escondia o valor que o organizador salvou.
        const available =
          sold > 0 && batch.quantity.trim() !== ""
            ? String(Math.max(0, parseInt(batch.quantity, 10) - sold))
            : batch.quantity;

        return (
          <div
            key={batch.id}
            className="flex flex-col gap-4 p-5 bg-gray-2 border border-gray-6 rounded-xl"
          >
            <div className="flex items-center gap-2">
              <h3 className="flex-1 text-gray-12 text-lg font-bold font-family-dm-sans leading-[1.1]">
                Lote {index + 1}
              </h3>
              {batches.length > 1 && batch.id === onSaleBatchId && (
                <span className="flex h-[26px] shrink-0 items-center rounded bg-[#21835d] px-2 font-family-dm-sans text-sm font-semibold leading-none text-primary-1">
                  Em venda
                </span>
              )}
              {index > 0 && sold === 0 && (
                <button
                  type="button"
                  title="Remover lote"
                  onClick={() => onRemoveBatch(batch.id)}
                  className="text-red-11 hover:text-red-12 transition-colors"
                >
                  <Trash2 className="size-5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="flex flex-col gap-2">
                <label className="text-gray-12 text-sm font-family-dm-sans">
                  Quantidade de vagas disponíveis
                </label>
                <Input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={available}
                  onChange={(e) => {
                    const v = e.target.value.replace(/\D/g, "");
                    onBatchChange(batch.id, "quantity", v ? String(parseInt(v, 10) + sold) : v);
                    if (v) {
                      onClearFieldError(`batch_quantity_${batch.id}`);
                    }
                  }}
                  onBlur={() => {
                    if (!String(batch.quantity).trim())
                      onSetFieldError(`batch_quantity_${batch.id}`, "Quantidade é obrigatória");
                  }}
                  placeholder="Ex: 500"
                  className={`h-12 ${formErrors[`batch_quantity_${batch.id}`] ? "border-red-8 focus-visible:ring-red-8" : ""}`}
                />
                {formErrors[`batch_quantity_${batch.id}`] && (
                  <p className="text-red-11 text-sm font-family-dm-sans">
                    {formErrors[`batch_quantity_${batch.id}`]}
                  </p>
                )}
                {sold >= 1 && (
                  <div className="flex items-start gap-1">
                    <span aria-hidden className="text-gray-11 text-base font-bold font-family-dm-sans leading-[1.3]">·</span>
                    <span className="text-gray-11 text-base font-normal font-family-dm-sans leading-[1.3]">
                      {sold} vaga{sold === 1 ? "" : "s"}{" "}
                      {sold === 1 ? "foi" : "foram"} vendida
                      {sold === 1 ? "" : "s"}.
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-gray-12 text-sm font-family-dm-sans">
                  Preço do ingresso
                </label>
                <Input
                  type="text"
                  value={batch.price}
                  onChange={(e) => {
                    const value = e.target.value.replace(/\D/g, "");
                    const formatted = value
                      ? `R$${(parseInt(value) / 100).toFixed(2).replace(".", ",")}`
                      : "";
                    onBatchChange(batch.id, "price", formatted);
                    if (formatted) onClearFieldError(`batch_price_${batch.id}`);
                  }}
                  onBlur={() => {
                    if (!batch.price.trim())
                      onSetFieldError(`batch_price_${batch.id}`, "Preço é obrigatório");
                  }}
                  placeholder="R$0,00"
                  className={`h-12 ${formErrors[`batch_price_${batch.id}`] ? "border-red-8 focus-visible:ring-red-8" : ""}`}
                />
                {formErrors[`batch_price_${batch.id}`] && (
                  <p className="text-red-11 text-sm font-family-dm-sans">
                    {formErrors[`batch_price_${batch.id}`]}
                  </p>
                )}
              </div>
            </div>

            {index > 0 && (
              <div className="flex flex-col gap-2">
                <p className="text-gray-12 text-sm font-family-dm-sans">
                  Quando este lote começa a ser vendido?
                </p>
                <div className="flex gap-4">
                  <div className="flex items-center gap-2">
                    <Radio
                      name={`startType-${batch.id}`}
                      checked={batch.startType === "date"}
                      onChange={() => onBatchChange(batch.id, "startType", "date")}
                    />
                    <span className="text-gray-12 text-sm font-family-dm-sans">
                      Por data
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Radio
                      name={`startType-${batch.id}`}
                      checked={batch.startType === "previous"}
                      onChange={() => onBatchChange(batch.id, "startType", "previous")}
                    />
                    <span className="text-gray-12 text-sm font-family-dm-sans">
                      Quando esgotar o lote anterior
                    </span>
                  </div>
                </div>
              </div>
            )}

            {index > 0 && batch.startType === "date" && (
              <div className="flex flex-col gap-6 md:flex-row md:gap-10">
                <div className="flex flex-col gap-2 w-full md:w-max">
                  <label className="text-gray-12 text-sm font-family-dm-sans">
                    Data de início
                  </label>
                  <div className="flex gap-2">
                    <DatePicker
                      value={batch.startDate}
                      onChange={(value) => {
                        onBatchSalePeriodChange(batch.id, "startDate", value);
                        if (value) onClearFieldError(`batch_startDate_${batch.id}`);
                      }}
                      error={!!formErrors[`batch_startDate_${batch.id}`]}
                      minDate={saleStartMinDate}
                      maxDate={parseLocalYmd(batch.endDate)}
                      className="w-max"
                    />
                    <TimePicker
                      value={batch.startTime}
                      onChange={(value) => {
                        onBatchSalePeriodChange(batch.id, "startTime", value);
                        if (value) onClearFieldError(`batch_startTime_${batch.id}`);
                      }}
                      placeholder="--:--"
                      className={`w-max ${formErrors[`batch_startTime_${batch.id}`] ? "border-red-10" : ""}`}
                    />
                  </div>
                  {formErrors[`batch_startDate_${batch.id}`] && (
                    <p className="text-red-11 text-sm font-family-dm-sans">
                      {formErrors[`batch_startDate_${batch.id}`]}
                    </p>
                  )}
                  {formErrors[`batch_startTime_${batch.id}`] && (
                    <p className="text-red-11 text-sm font-family-dm-sans">
                      {formErrors[`batch_startTime_${batch.id}`]}
                    </p>
                  )}
                </div>
                <div className="flex flex-col gap-2 w-full md:w-max">
                  <label className="text-gray-12 text-sm font-family-dm-sans">
                    Data de Término
                  </label>
                  <div className="flex gap-2">
                    <DatePicker
                      value={batch.endDate}
                      onChange={(value) => {
                        onBatchSalePeriodChange(batch.id, "endDate", value);
                        if (value) onClearFieldError(`batch_endDate_${batch.id}`);
                      }}
                      error={!!formErrors[`batch_endDate_${batch.id}`]}
                      minDate={parseLocalYmd(batch.startDate)}
                      className="w-max"
                    />
                    <TimePicker
                      value={batch.endTime}
                      onChange={(value) => {
                        onBatchSalePeriodChange(batch.id, "endTime", value);
                        if (value) onClearFieldError(`batch_endTime_${batch.id}`);
                      }}
                      placeholder="--:--"
                      className={`w-max ${formErrors[`batch_endTime_${batch.id}`] ? "border-red-10" : ""}`}
                    />
                  </div>
                  {formErrors[`batch_endDate_${batch.id}`] && (
                    <p className="text-red-11 text-sm font-family-dm-sans">
                      {formErrors[`batch_endDate_${batch.id}`]}
                    </p>
                  )}
                  {formErrors[`batch_endTime_${batch.id}`] && (
                    <p className="text-red-11 text-sm font-family-dm-sans">
                      {formErrors[`batch_endTime_${batch.id}`]}
                    </p>
                  )}
                </div>
              </div>
            )}
            {overlap?.[1] === index && (
              <p className="text-red-11 text-sm font-family-dm-sans">
                O período deste lote se cruza com o do lote {overlap[0] + 1}. Altere as datas de um deles.
              </p>
            )}
          </div>
        );
      })}

      <div className="flex justify-center w-full">
        <Button
          variant="outline"
          onClick={onAddBatch}
          className="border-gray-6 text-gray-12 w-full"
        >
          <Plus className="size-5" />
          Adicionar lote
        </Button>
      </div>
    </div>
  );
}
