import React, { useEffect, useState } from "react";
import { Box, Button, Flex, Heading, Stack, Text } from "@chakra-ui/react";
import { Field, PageTitle, useApi } from "./ui";

const codeOptions = { required: true, maxLength: 80, autoComplete: "off", spellCheck: false, autoCapitalize: "characters", placeholder: "Código impresso no livro" };

function CodePortal({ api, onLogin }) {
  const [code, setCode] = useState("");
  const [schools, setSchools] = useState(null);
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
      const result = schools === null
        ? await api.studentCode("aluno/entrar/", { code })
        : await api.studentCode("aluno/ativar/", {
            code, name: name.trim(), grade: grade.trim(),
            school_id: school === "other" ? null : Number(school),
          });
      if (result.activation_required) setSchools(result.schools);
      else { setCode(""); onLogin(result.profile); }
    } catch (reason) {
      setError(reason.message);
    } finally {
      setLoading(false);
    }
  }

  function backToCode() {
    setCode(""); setSchools(null); setName(""); setGrade(""); setSchool(""); setError("");
  }

  return <Flex minH="100vh" className="login-page" align="center" justify="center" p="5">
    <Stack as="main" w="full" maxW="540px" bg="white" borderRadius="28px" p={{ base: "6", md: "10" }} gap="5" boxShadow="0 28px 80px #33208025">
      <Box className="login-brand"><img src="/landing/logo.webp" alt="Little BIG Coders" /></Box>
      <Heading as="h1" size="2xl">{schools === null ? "Portal do aluno" : "Seu primeiro acesso"}</Heading>
      <Text color="gray.700">{schools === null ? "Entre com o código impresso no seu livro. Guarde-o e não compartilhe com outras pessoas." : "Complete seu cadastro para abrir seu livro."}</Text>
      <Box as="form" onSubmit={submit}>
        <Stack gap="4">
          {schools === null ? <Field label="Código do livro" {...codeOptions} value={code} onChange={event => setCode(event.target.value)} /> : <>
            <Field label="Nome do aluno" required maxLength={255} autoComplete="name" value={name} onChange={event => setName(event.target.value)} />
            <Field label="Série" required maxLength={30} placeholder="Ex.: 5º ano" value={grade} onChange={event => setGrade(event.target.value)} />
            <Field label="Escola"><select required className="student-school-select" value={school} onChange={event => setSchool(event.target.value)}>
              <option value="" disabled>Selecione sua escola</option>
              {schools.map(item => <option key={item.id} value={item.id}>{item.name}{item.city ? ` · ${item.city}` : ""}{item.state ? `/${item.state}` : ""}</option>)}
              <option value="other">Outro</option>
            </select></Field>
          </>}
          {error && <Text role="alert" color="red.700">{error}</Text>}
          <Button type="submit" colorPalette="purple" loading={loading}>{schools === null ? "Entrar" : "Concluir cadastro"}</Button>
        </Stack>
      </Box>
      {schools === null
        ? <Text fontSize="sm" bg="purple.50" p="4" borderRadius="lg"><strong>Já tem uma conta e comprou outro livro?</strong> Entre com o código do livro anterior e escolha <strong>Adicionar um novo livro</strong> no painel. Assim, seus livros ficam na mesma conta.</Text>
        : <Button variant="ghost" disabled={loading} onClick={backToCode} alignSelf="start">Voltar ao código</Button>}
      {schools === null && <Button asChild variant="ghost" alignSelf="start"><a href="/#login">Acesso de professores e administração</a></Button>}
    </Stack>
  </Flex>;
}


export function StudentPortal({ api, onLogin }) {
  const [mode, setMode] = useState(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [initialToken, setInitialToken] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get("confirmar"));
  useEffect(() => {
    const captureLink = () => {
      const incoming = new URLSearchParams(window.location.hash.slice(1)).get("confirmar");
      if (incoming) setInitialToken(incoming);
    };
    window.addEventListener("hashchange", captureLink);
    return () => window.removeEventListener("hashchange", captureLink);
  }, []);
  useEffect(() => {
    if (initialToken && window.location.hash.startsWith("#confirmar=")) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    const controller = new AbortController();
    setError("");
    api.request("aluno/modo/", { signal: controller.signal }).then(
      data => { if (!controller.signal.aborted) setMode(data.mode); },
      () => { if (!controller.signal.aborted) setError("Não foi possível abrir o portal. Tente novamente."); },
    );
    return () => controller.abort();
  }, [api, revision, initialToken]);
  if (error) return <Stack p="8"><Text role="alert">{error}</Text><Button onClick={() => setRevision(n => n + 1)}>Tentar novamente</Button></Stack>;
  if (!mode) return <Text role="status" p="8">Abrindo o portal do aluno…</Text>;
  return mode === "email" ? <EmailPortal api={api} onLogin={onLogin} key={initialToken ?? "email"} initialToken={initialToken} />
                          : <CodePortal api={api} onLogin={onLogin} />;
}

function EmailPortal({ api, onLogin, initialToken }) {
  const [email, setEmail] = useState("");
  const [token, setToken] = useState(initialToken ?? "");
  const [registration, setRegistration] = useState(null);
  const [code, setCode] = useState("");
  const [showEmail, setShowEmail] = useState(false);
  const [name, setName] = useState("");
  const [grade, setGrade] = useState("");
  const [school, setSchool] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (loading) return;
    setLoading(true); setError(""); setMessage("");
    try {
      if (registration) {
        const result = await api.studentCode("aluno/email/cadastrar/", {
          token: registration.registration_token, name: name.trim(),
          grade: grade.trim(), school_id: school === "other" ? null : Number(school),
        });
        onLogin(result.profile);
      } else if (token) {
        const result = await api.studentCode("aluno/email/confirmar/", { token });
        if (result.activation_required) { setToken(""); setRegistration(result); }
        else onLogin(result.profile);
      } else if (!showEmail) {
        await api.request("aluno/email/codigo/", { method: "POST", body: { code } });
        setShowEmail(true);
      } else {
        const result = await api.studentCode("aluno/email/enviar/", { email: email.trim(), code });
        setMessage(result.detail);
      }
    } catch (reason) {
      setError(reason.message);
    } finally {
      setLoading(false);
    }
  }

  const title = registration ? "Seu primeiro acesso" : token ? "Confirme sua entrada" : showEmail ? "Informe seu e-mail" : "Portal do aluno";
  return <Flex minH="100vh" className="login-page" align="center" justify="center" p="5">
    <Stack as="main" w="full" maxW="540px" bg="white" borderRadius="28px" p={{ base: "6", md: "10" }} gap="5" boxShadow="0 28px 80px #33208025">
      <Box className="login-brand"><img src="/landing/logo.webp" alt="Little BIG Coders" /></Box>
      <Heading as="h1" size="2xl">{title}</Heading>
      <Text color="gray.700">{registration ? "Preencha seus dados para concluir o cadastro." : token ? "Continue para entrar ou completar seu cadastro." : showEmail ? "Enviaremos um link para você confirmar o e-mail e entrar sem senha." : "Informe o código impresso no seu livro para continuar."}</Text>
      <Box as="form" onSubmit={submit}>
        <Stack gap="4">
          {registration ? <>
            <Field label="Nome do aluno" required maxLength={255} autoComplete="name" value={name} onChange={e => setName(e.target.value)} />
            <Field label="Série" required maxLength={30} placeholder="Ex.: 5º ano" value={grade} onChange={e => setGrade(e.target.value)} />
            <Field label="Escola"><select required className="student-school-select" value={school} onChange={e => setSchool(e.target.value)}>
              <option value="" disabled>Selecione sua escola</option>
              {registration.schools.map(item => <option key={item.id} value={item.id}>{item.name}{item.city ? ` · ${item.city}` : ""}{item.state ? `/${item.state}` : ""}</option>)}
              <option value="other">Outro</option>
            </select></Field>
          </> : !token && (showEmail
            ? <Field label="E-mail" type="email" autoComplete="email" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} />
            : <Field label="Código do livro" {...codeOptions} value={code} onChange={e => setCode(e.target.value)} />)}
          {message && <Text role="status" color="green.800">{message}</Text>}
          {error && <Text role="alert" color="red.700">{error}</Text>}
          <Button type="submit" colorPalette="purple" loading={loading}>{registration ? "Concluir cadastro" : token ? "Continuar" : showEmail ? "Enviar link de acesso" : "Continuar"}</Button>
        </Stack>
      </Box>
      {registration || token
        ? <Button variant="ghost" disabled={loading} onClick={() => { setRegistration(null); setToken(""); setCode(""); setShowEmail(false); setError(""); }} alignSelf="start">Voltar ao início</Button>
        : <>
          {showEmail && <Button variant="ghost" disabled={loading} onClick={() => { setShowEmail(false); setMessage(""); setError(""); }} alignSelf="start">Voltar ao código</Button>}
          <Text fontSize="sm" bg="purple.50" p="4" borderRadius="lg"><strong>Comprou outro livro?</strong> Informe o código novo e use o mesmo e-mail para manter seus livros e seu histórico juntos.</Text>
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
