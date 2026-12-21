import React, { useState } from "react";
import { Box, Button, Flex, Stack, Text, Textarea } from "@chakra-ui/react";
import { Field, PageTitle, Resource, useApi, useResource } from "./ui";

export function AdminBookCodes() {
  const resource = useResource("admin/printed-book-codes/");
  return <Box className="content-card">
    <PageTitle title="Códigos dos livros" subtitle="Emita um código por exemplar para o aluno acessar o livro no portal." />
    <Resource resource={resource}>{data => <IssueForm books={data.books} today={data.today} />}</Resource>
  </Box>;
}

function IssueForm({ books, today }) {
  const api = useApi();
  const [book, setBook] = useState("");
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (busy || result) return;
    setBusy(true);
    setError("");
    try {
      setResult(await api.request("admin/printed-book-codes/", {
        method: "POST", body: { book: Number(book), quantity: Number(quantity), valid_from: start, valid_until: end },
      }));
    } catch (reason) {
      setError(reason.message);
    } finally {
      setBusy(false);
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([`codigo\n${result.codes.join("\n")}\n`], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `codigos-livro-${result.book_id}.csv`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (result) return <Stack mt="5" gap="4">
    <Text role="status" color="green.800">{result.codes.length} código(s) emitido(s) para “{result.title}”.</Text>
    <Text>Baixe agora o arquivo para impressão. Os códigos completos são mostrados uma única vez. Mantenha o arquivo privado.</Text>
    <Textarea aria-label="Códigos emitidos" readOnly rows={Math.min(10, Math.max(2, result.codes.length))} value={result.codes.join("\n")} fontFamily="mono" />
    <Flex gap="3" wrap="wrap">
      <Button colorPalette="purple" onClick={download}>Baixar CSV</Button>
      <Button variant="outline" onClick={() => { if (window.confirm("Já guardou os códigos? Eles não poderão ser exibidos de novo.")) setResult(null); }}>Emitir outro lote</Button>
    </Flex>
  </Stack>;

  if (!books.length) return <Text mt="5">Cadastre um livro ativo antes de emitir códigos.</Text>;
  return <Box as="form" onSubmit={submit} mt="5" maxW="620px">
    <Stack gap="4">
      <Field label="Livro"><select className="student-school-select" required value={book} onChange={e => setBook(e.target.value)}>
        <option value="" disabled>Selecione o livro</option>
        {books.map(item => <option key={item.id} value={item.id}>{item.title} · {item.school_year}{item.edition ? ` · ${item.edition}` : ""}</option>)}
      </select></Field>
      <Field label="Quantidade de códigos" type="number" min="1" max="100" required value={quantity} onChange={e => setQuantity(e.target.value)} />
      <Field label="Válido a partir de" type="date" required value={start} onChange={e => setStart(e.target.value)} />
      <Field label="Válido até" type="date" min={start > today ? start : today} required value={end} onChange={e => setEnd(e.target.value)} />
      {error && <Text role="alert" color="red.700">{error}</Text>}
      <Button type="submit" colorPalette="purple" alignSelf="start" loading={busy}>Gerar códigos</Button>
    </Stack>
  </Box>;
}
