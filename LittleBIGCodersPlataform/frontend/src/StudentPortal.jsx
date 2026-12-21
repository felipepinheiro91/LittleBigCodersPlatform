import React, { useState } from "react";
import { Box, Button, Flex, Heading, Stack, Text } from "@chakra-ui/react";
import { Field, PageTitle, useApi } from "./ui";

const codeOptions = { required: true, maxLength: 80, autoComplete: "off", spellCheck: false, autoCapitalize: "characters", placeholder: "Código impresso no livro" };

export function StudentPortal({ api, onLogin }) {
  const [step, setStep] = useState("code");
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [previousCode, setPreviousCode] = useState("");
  const [schools, setSchools] = useState([]);
  const [name, setName] = useState("");
  const [grade, setGrade] = useState("");
  const [school, setSchool] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      if (step === "code") {
        await api.request("aluno/entrar/", { method: "POST", body: { code } });
        setStep("email");
        return;
      }
      const identity = { code, email: email.trim() };
      const result = step === "profile"
        ? await api.studentCode("aluno/ativar/", {
            ...identity, name: name.trim(), grade: grade.trim(),
            school_id: school === "other" ? null : Number(school),
          })
        : await api.studentCode("aluno/identificar/", {
            ...identity, ...(step === "previous" ? { previous_code: previousCode } : {}),
          });
      if (result.activation_required) { setSchools(result.schools); setStep("profile"); }
      else if (result.previous_code_required) setStep("previous");
      else { setCode(""); setPreviousCode(""); onLogin(result.profile); }
    } catch (reason) {
      setError(reason.message);
    } finally {
      setLoading(false);
    }
  }

  const copy = {
    code: ["Portal do aluno", "Informe o código impresso no seu livro.", "Continuar"],
    email: ["Informe seu e-mail", "Use o mesmo endereço se você já tem conta. Não vamos enviar e-mail.", "Continuar"],
    previous: ["Confirme sua conta", "Informe um código de livro que você já usava nessa conta para vincular o novo.", "Vincular e entrar"],
    profile: ["Seu primeiro acesso", "Complete seu cadastro para abrir seu livro.", "Concluir cadastro"],
  }[step];

  return <Flex minH="100vh" className="login-page" align="center" justify="center" p="5">
    <Stack as="main" w="full" maxW="540px" bg="white" borderRadius="28px" p={{ base: "6", md: "10" }} gap="5" boxShadow="0 28px 80px #33208025">
      <Box className="login-brand"><img src="/landing/logo.webp" alt="Little BIG Coders" /></Box>
      <Heading as="h1" size="2xl">{copy[0]}</Heading>
      <Text color="gray.700">{copy[1]}</Text>
      <Box as="form" onSubmit={submit}>
        <Stack gap="4">
          {step === "code" && <Field key="code" label="Código do livro" {...codeOptions} value={code} onChange={e => setCode(e.target.value)} />}
          {step === "email" && <Field key="email" label="E-mail" type="email" autoComplete="email" maxLength={254} required value={email} onChange={e => setEmail(e.target.value)} />}
          {step === "previous" && <Field key="previous" label="Código de um livro anterior" {...codeOptions} value={previousCode} onChange={e => setPreviousCode(e.target.value)} />}
          {step === "profile" && <>
            <Field label="Nome do aluno" required maxLength={255} autoComplete="name" value={name} onChange={e => setName(e.target.value)} />
            <Field label="Série"><select required className="student-school-select" value={grade} onChange={e => setGrade(e.target.value)}>
              <option value="" disabled>Selecione a série</option>
              {Array.from({ length: 9 }, (_, index) => `${index + 1}º ano`).map(year => <option key={year} value={year}>{year}</option>)}
            </select></Field>
            <Field label="Escola"><select required className="student-school-select" value={school} onChange={e => setSchool(e.target.value)}>
              <option value="" disabled>Selecione sua escola</option>
              {schools.map(item => <option key={item.id} value={item.id}>{item.name}{item.city ? ` · ${item.city}` : ""}{item.state ? `/${item.state}` : ""}</option>)}
              <option value="other">Outro</option>
            </select></Field>
          </>}
          {error && <Text role="alert" color="red.700">{error}</Text>}
          <Button type="submit" colorPalette="purple" loading={loading}>{copy[2]}</Button>
        </Stack>
      </Box>
      {step !== "code"
        ? <Button variant="ghost" disabled={loading} onClick={() => { setStep(step === "email" ? "code" : "email"); setError(""); setPreviousCode(""); }} alignSelf="start">Voltar</Button>
        : <>
          <Text fontSize="sm" bg="purple.50" p="4" borderRadius="lg"><strong>Comprou outro livro?</strong> Use o mesmo e-mail para manter seus livros juntos. Se já estiver logado, use <strong>Adicionar um novo livro</strong> no painel.</Text>
          <Button asChild variant="ghost" alignSelf="start"><a href="/#login">Acesso de professores e administração</a></Button>
        </>}
    </Stack>
  </Flex>;
}

export function AddBook({ onBack, onBooks }) {
  const api = useApi();
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (loading) return;
    setLoading(true); setMessage(""); setError("");
    try {
      const data = await api.request("aluno/livros/", { method: "POST", body: { code } });
      setCode("");
      setMessage(data.already_linked ? `“${data.title}” já está na sua conta.` : `“${data.title}” foi adicionado à sua conta.`);
    } catch (reason) {
      setError(reason.message);
    } finally {
      setLoading(false);
    }
  }

  return <>
    <Button alignSelf="start" variant="ghost" onClick={onBack}>← Voltar ao início</Button>
    <PageTitle title="Adicionar um novo livro" subtitle="Use o código do livro novo. Sua conta e seu histórico continuam os mesmos." />
    <Box className="content-card" maxW="lg" as="form" onSubmit={submit}>
      <Stack gap="4">
        <Field label="Código do novo livro" {...codeOptions} value={code} onChange={event => setCode(event.target.value)} />
        {error && <Text role="alert" color="red.700">{error}</Text>}
        {message && <Text role="status" color="green.800">{message}</Text>}
        <Button type="submit" colorPalette="purple" loading={loading}>Adicionar livro</Button>
        {message && <Button variant="outline" onClick={onBooks}>Ver meus livros</Button>}
      </Stack>
    </Box>
  </>;
}
