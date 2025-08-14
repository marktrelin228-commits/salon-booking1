import React, { useMemo, useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Check, Clock, Scissors, Sparkles, Phone, Mail, MapPin, ShieldCheck, Calendar as CalendarIcon, Receipt, Download, Printer } from "lucide-react";

// ---------------------------------------------
// Утилиты
// ---------------------------------------------
const EUR = new Intl.NumberFormat("ru-RU", { style: "currency", currency: "EUR" });

function minutesToHM(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} мин`;
  if (m === 0) return `${h} ч`;
  return `${h} ч ${m} мин`;
}

function pad(n) { return n.toString().padStart(2, "0"); }

function genTimeSlots({ open = 9, close = 20, step = 30 }) {
  const slots = [];
  for (let h = open; h <= close; h++) {
    for (let m = 0; m < 60; m += step) {
      if (h === close && m > 0) break;
      slots.push(`${pad(h)}:${pad(m)}`);
    }
  }
  return slots;
}

function makeICS({ id, title, description, location, start, end }) {
  const fmt = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Salon Booking//RU//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${id}@salon.local`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${title}`,
    `DESCRIPTION:${description.replace(/\n/g, "\\n")}`,
    `LOCATION:${location}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  return new Blob([ics], { type: "text/calendar;charset=utf-8" });
}

// ---------------------------------------------
// Данные услуг
// ---------------------------------------------
const SERVICES = [
  {
    id: "manicure",
    name: "Маникюр",
    price: 35,
    duration: 60,
    icon: Scissors,
    desc: "Гигиенический маникюр, придание формы, покрытие по желанию.",
  },
  {
    id: "pedicure",
    name: "Педикюр",
    price: 50,
    duration: 75,
    icon: Scissors,
    desc: "Классический педикюр, уход за стопой и ногтями, покрытие.",
  },
  {
    id: "whitening",
    name: "Отбеливание зубов",
    price: 120,
    duration: 90,
    icon: Sparkles,
    desc: "Косметическое отбеливание, консультация и рекомендации по уходу.",
  },
];

const MASTERS = [
  { id: "anna", name: "Анна" },
  { id: "maria", name: "Мария" },
  { id: "denis", name: "Денис" },
];

// ---------------------------------------------
// Компоненты
// ---------------------------------------------
function ServiceCard({ service, selected, toggle }) {
  const Icon = service.icon;
  return (
    <Card className={`relative overflow-hidden transition ${selected ? "ring-2 ring-primary" : "hover:shadow-lg"}`}>
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="rounded-2xl p-2 bg-muted"><Icon className="h-5 w-5" /></div>
          <CardTitle className="text-lg">{service.name}</CardTitle>
        </div>
        {selected ? <Badge className="bg-primary">Выбрано</Badge> : <Badge variant="outline">{EUR.format(service.price)}</Badge>}
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">{service.desc}</p>
        <div className="flex items-center gap-2 text-sm text-muted-foreground"><Clock className="h-4 w-4" /> {minutesToHM(service.duration)}</div>
        <div className="pt-2">
          <Button onClick={() => toggle(service.id)} variant={selected ? "secondary" : "default"} className="w-full rounded-2xl">
            {selected ? "Убрать услугу" : "Добавить услугу"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function BookingApp() {
  const [selected, setSelected] = useState([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [master, setMaster] = useState(MASTERS[0].id);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState("10:00");
  const [notes, setNotes] = useState("");
  const [consent, setConsent] = useState(false);
  const [confirmData, setConfirmData] = useState(null);
  const [busy, setBusy] = useState({}); // {"2025-08-14": {"10:00": true}}

  // загрузка локальных броней (для примера без бэкенда)
  useEffect(() => {
    const saved = JSON.parse(localStorage.getItem("salon-bookings") || "[]");
    const b = {};
    for (const item of saved) {
      b[item.date] = b[item.date] || {};
      b[item.date][item.time] = true;
    }
    setBusy(b);
  }, []);

  const totals = useMemo(() => {
    const sel = SERVICES.filter(s => selected.includes(s.id));
    const totalPrice = sel.reduce((sum, s) => sum + s.price, 0);
    const totalMins = sel.reduce((sum, s) => sum + s.duration, 0);
    return { totalPrice, totalMins, sel };
  }, [selected]);

  const times = useMemo(() => {
    const slots = genTimeSlots({ open: 9, close: 20, step: 30 });
    // запретим слоты, выходящие за рамки рабочего дня по длительности
    return slots.filter((t) => {
      const [h, m] = t.split(":").map(Number);
      const start = h * 60 + m;
      const end = start + Math.max(totals.totalMins || 30, 30);
      return end <= 20 * 60; // до 20:00
    });
  }, [totals.totalMins]);

  function toggleService(id) {
    setSelected((prev) => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }

  function validate() {
    const errs = [];
    if (selected.length === 0) errs.push("Выберите хотя бы одну услугу");
    if (!name.trim()) errs.push("Укажите имя");
    if (!/^[+]?\d[\d\s-]{6,}$/.test(phone)) errs.push("Телефон в формате +372...");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs.push("Проверьте e-mail");
    if (!consent) errs.push("Необходимо согласие с политикой");
    return errs;
  }

  function handleSubmit(e) {
    e.preventDefault();
    const errs = validate();
    if (errs.length) {
      alert("Проверьте форму:\n- " + errs.join("\n- "));
      return;
    }

    const id = `BK${Date.now()}`;
    const dateTimeStart = new Date(`${date}T${time}:00`);
    const dateTimeEnd = new Date(dateTimeStart.getTime() + (totals.totalMins || 30) * 60000);

    const booking = {
      id,
      services: totals.sel.map(s => s.name).join(", "),
      totalPrice: totals.totalPrice,
      totalMins: totals.totalMins,
      name, phone, email, master,
      date, time,
      notes,
      startISO: dateTimeStart.toISOString(),
      endISO: dateTimeEnd.toISOString(),
    };

    // сохраняем локально (эмуляция бэкенда)
    const saved = JSON.parse(localStorage.getItem("salon-bookings") || "[]");
    saved.push(booking);
    localStorage.setItem("salon-bookings", JSON.stringify(saved));

    setConfirmData(booking);
  }

  function downloadICS() {
    if (!confirmData) return;
    const start = new Date(confirmData.startISO);
    const end = new Date(confirmData.endISO);

    // Формируем описание и обрезаем до 350 символов (ограничение некоторых календарей)
    const rawDesc = `Клиент: ${confirmData.name}\nТелефон: ${confirmData.phone}\nМастер: ${MASTERS.find(m=>m.id===confirmData.master)?.name || ""}\nСумма: ${EUR.format(confirmData.totalPrice)}\nДлительность: ${minutesToHM(confirmData.totalMins)}\nПримечания: ${confirmData.notes || "—"}`;
    const shortDesc = rawDesc.length > 350 ? rawDesc.slice(0, 347) + "..." : rawDesc;

    const blob = makeICS({
      id: confirmData.id,
      title: `Запись: ${confirmData.services}`,
      description: shortDesc,
      location: "Tallinn, Ваш салон",
      start,
      end,
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${confirmData.id}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const whatsAppText = useMemo(() => {
    if (!confirmData) return "";
    const m = MASTERS.find(m=>m.id===confirmData.master)?.name || "";
    return encodeURIComponent(
      `Здравствуйте! Хочу подтвердить запись ${confirmData.date} в ${confirmData.time}.\n` +
      `Услуги: ${confirmData.services}.\n` +
      `Клиент: ${confirmData.name}, телефон ${confirmData.phone}.\n` +
      `Мастер: ${m}. Сумма: ${EUR.format(confirmData.totalPrice)}.`
    );
  }, [confirmData]);

  const totalSummary = totals.sel.map(s => s.name).join(" · ") || "Выберите услуги";

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/40">
      {/* Header */}
      <header className="sticky top-0 z-30 backdrop-blur supports-[backdrop-filter]:bg-background/80 border-b">
        <div className="mx-auto max-w-6xl px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Sparkles className="h-6 w-6" />
            <span className="font-semibold tracking-tight">Ваш салон красоты — Tallinn</span>
          </div>
          <div className="hidden md:flex items-center gap-6 text-sm text-muted-foreground">
            <div className="flex items-center gap-2"><Phone className="h-4 w-4" /> +372 5555 5555</div>
            <div className="flex items-center gap-2"><Mail className="h-4 w-4" /> hello@salon.ee</div>
            <div className="flex items-center gap-2"><MapPin className="h-4 w-4" /> Tallinn</div>
          </div>
          <Button className="rounded-2xl" onClick={() => document.getElementById("booking")?.scrollIntoView({ behavior: "smooth" })}>Записаться</Button>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-4 py-12">
        <div className="grid md:grid-cols-2 gap-8 items-center">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="space-y-6">
            <h1 className="text-3xl sm:text-4xl font-bold leading-tight">Маникюр · Педикюр · Отбеливание зубов</h1>
            <p className="text-muted-foreground">Онлайн‑запись за 30 секунд. Прозрачные цены, аккуратная работа и приятная атмосфера в центре Таллинна.</p>
            <div className="flex flex-wrap items-center gap-3">
              <Badge variant="secondary" className="rounded-xl"><ShieldCheck className="h-3.5 w-3.5 mr-1" /> Стерильность</Badge>
              <Badge variant="secondary" className="rounded-xl"><Clock className="h-3.5 w-3.5 mr-1" /> Точно по времени</Badge>
              <Badge variant="secondary" className="rounded-xl"><Sparkles className="h-3.5 w-3.5 mr-1" /> Премиум‑материалы</Badge>
            </div>
            <div className="flex gap-3">
              <Button size="lg" className="rounded-2xl" onClick={() => document.getElementById("booking")?.scrollIntoView({ behavior: "smooth" })}>Онлайн‑запись</Button>
              <Button size="lg" variant="secondary" className="rounded-2xl" onClick={() => document.getElementById("services")?.scrollIntoView({ behavior: "smooth" })}>Цены и услуги</Button>
            </div>
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.1 }} className="">
            <Card className="rounded-3xl shadow-lg">
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><CalendarIcon className="h-5 w-5" /> Быстрая запись</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm text-muted-foreground">
                <div className="flex items-center justify-between"><span>Маникюр</span><span>{EUR.format(35)} · 60 мин</span></div>
                <div className="flex items-center justify-between"><span>Педикюр</span><span>{EUR.format(50)} · 75 мин</span></div>
                <div className="flex items-center justify-between"><span>Отбеливание зубов</span><span>{EUR.format(120)} · 90 мин</span></div>
                <p className="text-xs">Цены примерные — отредактируйте под ваш салон.</p>
              </CardContent>
            </Card>
          </motion.div>
        </div>
      </section>

      {/* Services */}
      <section id="services" className="mx-auto max-w-6xl px-4 pb-4">
        <h2 className="text-2xl font-semibold mb-4">Услуги и цены</h2>
        <div className="grid md:grid-cols-3 gap-4">
          {SERVICES.map(s => (
            <ServiceCard key={s.id} service={s} selected={selected.includes(s.id)} toggle={toggleService} />
          ))}
        </div>
      </section>

      {/* Booking */}
      <section id="booking" className="mx-auto max-w-6xl px-4 py-8">
        <Card className="rounded-3xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Receipt className="h-5 w-5" /> Оформление записи</CardTitle>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="form" className="w-full">
              <TabsList className="mb-6">
                <TabsTrigger value="form">Форма</TabsTrigger>
                <TabsTrigger value="today">Мои брони (локально)</TabsTrigger>
              </TabsList>
              <TabsContent value="form">
                <form onSubmit={handleSubmit} className="grid md:grid-cols-3 gap-6">
                  <div className="md:col-span-2 space-y-6">
                    {/* Contact */}
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <Label>Имя*</Label>
                        <Input value={name} onChange={e=>setName(e.target.value)} placeholder="Ваше имя" className="rounded-2xl" />
                      </div>
                      <div>
                        <Label>Телефон*</Label>
                        <Input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+372 ..." className="rounded-2xl" />
                      </div>
                      <div>
                        <Label>E‑mail</Label>
                        <Input value={email} onChange={e=>setEmail(e.target.value)} placeholder="example@mail.ee" className="rounded-2xl" />
                      </div>
                      <div>
                        <Label>Мастер</Label>
                        <Select value={master} onValueChange={setMaster}>
                          <SelectTrigger className="rounded-2xl"><SelectValue placeholder="Выберите мастера" /></SelectTrigger>
                          <SelectContent>
                            {MASTERS.map(m => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {/* Date & Time */}
                    <div className="grid sm:grid-cols-3 gap-4 items-end">
                      <div>
                        <Label>Дата</Label>
                        <Input type="date" value={date} min={new Date().toISOString().slice(0,10)} onChange={e=>setDate(e.target.value)} className="rounded-2xl" />
                      </div>
                      <div>
                        <Label>Время начала</Label>
                        <Select value={time} onValueChange={setTime}>
                          <SelectTrigger className="rounded-2xl"><SelectValue placeholder="Время" /></SelectTrigger>
                          <SelectContent className="max-х-64 max-h-64">
                            {times.map(t => {
                              const isBusy = busy?.[date]?.[t];
                              return (
                                <SelectItem key={t} value={t} disabled={isBusy}>
                                  {t}{isBusy ? " — занято" : ""}
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label>Примечания</Label>
                        <Textarea value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Нужен френч, чувствительность эмали и т.п." className="rounded-2xl" />
                      </div>
                    </div>

                    {/* Consent */}
                    <label className="flex items-start gap-3 text-sm mt-2">
                      <input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} className="mt-1" />
                      <span>Соглашаюсь с обработкой персональных данных и политикой конфиденциальности.</span>
                    </label>
                  </div>

                  {/* Summary */}
                  <div className="md:col-span-1">
                    <div className="sticky top-24">
                      <Card className="rounded-3xl border-dashed">
                        <CardHeader>
                          <CardTitle className="text-base">Итого</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                          <div className="text-sm text-muted-foreground">{totalSummary}</div>
                          <div className="flex items-center justify-between text-sm"><span>Длительность</span><span>{totals.totalMins ? minutesToHM(totals.totalMins) : "—"}</span></div>
                          <div className="flex items-center justify-between text-base font-semibold"><span>Сумма</span><span>{totals.totalPrice ? EUR.format(totals.totalPrice) : "—"}</span></div>
                          <Button type="submit" className="w-full rounded-2xl" size="lg" disabled={selected.length===0}><Check className="h-4 w-4 mr-2" />Подтвердить запись</Button>
                          <p className="text-xs text-muted-foreground">Без предоплаты. Оплата в салоне. Время будет подтверждено администратором.</p>
                        </CardContent>
                      </Card>
                    </div>
                  </div>
                </form>
              </TabsContent>

              <TabsContent value="today">
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">Ниже показаны брони, сохранённые в этом браузере (демо без сервера).</p>
                  <LocalBookings busy={busy} setBusy={setBusy} />
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </section>

      {/* Footer */}
      <footer className="border-t mt-12">
        <div className="mx-auto max-w-6xl px-4 py-8 grid sm:grid-cols-3 gap-6 text-sm">
          <div className="space-y-2">
            <div className="font-semibold">Контакты</div>
            <div className="flex items-center gap-2"><Phone className="h-4 w-4" /> +372 5555 5555</div>
            <div className="flex items-center gap-2"><Mail className="h-4 w-4" /> hello@salon.ee</div>
            <div className="flex items-center gap-2"><MapPin className="h-4 w-4" /> Tallinn</div>
          </div>
          <div className="space-y-2">
            <div className="font-semibold">График работы</div>
            <div>Пн–Сб: 09:00–20:00</div>
            <div>Вс: выходной</div>
          </div>
          <div className="space-y-2">
            <div className="font-semibold">Юридическая информация</div>
            <div className="text-muted-foreground">ООО «Ваш салон». Политика конфиденциальности, обработка персональных данных.</div>
          </div>
        </div>
      </footer>

      {/* Dialog confirm */}
      <Dialog open={!!confirmData} onOpenChange={(open)=>!open && setConfirmData(null)}>
        <DialogContent className="rounded-3xl">
          <DialogHeader>
            <DialogTitle>Бронь создана</DialogTitle>
            <DialogDescription>Сохраните данные и добавьте событие в календарь.</DialogDescription>
          </DialogHeader>
          {confirmData && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div className="text-muted-foreground">Номер</div><div className="font-medium">{confirmData.id}</div>
                <div className="text-muted-foreground">Дата</div><div className="font-medium">{confirmData.date} · {confirmData.time}</div>
                <div className="text-muted-foreground">Услуги</div><div className="font-medium">{confirmData.services}</div>
                <div className="text-muted-foreground">Мастер</div><div className="font-medium">{MASTERS.find(m=>m.id===confirmData.master)?.name}</div>
                <div className="text-muted-foreground">Итого</div><div className="font-medium">{EUR.format(confirmData.totalPrice)} / {minutesToHM(confirmData.totalMins)}</div>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <Button onClick={downloadICS} className="rounded-2xl"><Download className="h-4 w-4 mr-2" /> В календарь (.ics)</Button>
                <a className="inline-flex items-center justify-center rounded-2xl border px-4 py-2 text-sm font-medium hover:bg-muted" href={`https://wa.me/37255555555?text=${whatsAppText}`} target="_blank" rel="noreferrer">
                  Подтвердить в WhatsApp
                </a>
                <Button variant="secondary" onClick={()=>window.print()} className="rounded-2xl"><Printer className="h-4 w-4 mr-2" /> Распечатать</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function LocalBookings({ busy, setBusy }) {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const saved = JSON.parse(localStorage.getItem("salon-bookings") || "[]");
    setItems(saved.reverse());
  }, []);

  function remove(id) {
    const saved = JSON.parse(localStorage.getItem("salon-bookings") || "[]");
    const next = saved.filter(x => x.id !== id);
    localStorage.setItem("salon-bookings", JSON.stringify(next));
    setItems(next);
    // перестраиваем busy
    const b = {};
    for (const item of next) {
      b[item.date] = b[item.date] || {};
      b[item.date][item.time] = true;
    }
    setBusy(b);
  }

  if (items.length === 0) return <div className="text-sm text-muted-foreground">Пока нет локальных броней.</div>;

  return (
    <div className="grid gap-3">
      {items.map(b => (
        <Card key={b.id} className="rounded-2xl">
          <CardContent className="py-4 grid md:grid-cols-5 gap-2 text-sm">
            <div className="font-medium">{b.date} · {b.time}</div>
            <div className="md:col-span-2">{b.services}</div>
            <div>{EUR.format(b.totalPrice)}</div>
            <div className="flex justify-end">
              <Button variant="secondary" size="sm" className="rounded-xl" onClick={()=>remove(b.id)}>Удалить</Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
