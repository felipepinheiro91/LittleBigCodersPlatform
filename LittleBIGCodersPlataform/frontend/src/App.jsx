import React, { useEffect, useState } from "react";
import { Badge, Box, Button, Flex, Heading, SimpleGrid, Stack, Text } from "@chakra-ui/react";
import { createApi } from "./api";
import { ApiContext, Field } from "./ui";
import { Home, Books, Book, Classes, Achievements, Attempts } from "./pages";
import { Performance } from "./performance";
import { Sequences } from "./sequences";
import { Quiz } from "./quiz";
import { AdminOverview, AdminPanel } from "./admin";
import { MaterialScreen } from "./MaterialViewer";
import { MobileNavigation } from "./MobileNavigation";
import { LandingPage } from "./LandingPage";
import { StudentPortal, AddBook } from "./StudentPortal";

function Logo() {
  return <Flex align="center" gap="2"><Box className="logo-mark">&lt;/&gt;</Box><Text fontWeight="800" fontSize={{ base: "lg", md: "xl" }}>Little<span className="accent">BIG</span> Coders</Text></Flex>;
}
function Login({ api, onLogin, onBack }) {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function submit(event) {
    event.preventDefault(); setLoading(true); setError("");
    try { onLogin(await api.signIn(login.trim(), password)); }
    catch (reason) { setError(reason.message); }
    finally { setLoading(false); }
  }
  return <Flex minH="100vh" className="login-page" align="center" justify="center" p="5"><SimpleGrid columns={{ base: 1, lg: 2 }} maxW="1080px" w="full" bg="white" borderRadius="32px" overflow="hidden" boxShadow="0 28px 80px #33208025"><Stack p={{ base: "8", md: "12" }} gap="7"><Button alignSelf="start" variant="ghost" onClick={onBack}>← Voltar ao site</Button><Heading as="h1" className="login-brand"><img src="/landing/logo.webp" alt="Little BIG Coders" /></Heading><Text>Entre com as credenciais cadastradas pela sua escola.</Text><Button asChild variant="outline" colorPalette="purple"><a href="/aluno">Sou aluno e tenho o código do livro</a></Button><Box as="form" onSubmit={submit}><Stack gap="4"><Field label="Login" autoComplete="username" required value={login} onChange={event => setLogin(event.target.value)} /><Field label="Senha" type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} />{error && <Text role="alert" color="red.700">{error}</Text>}<Button type="submit" colorPalette="purple" loading={loading}>Entrar na plataforma</Button></Stack></Box></Stack><Stack className="login-illustration" p="10" justify="space-between" minH="620px" display={{ base: "none", lg: "flex" }}><Badge alignSelf="start" colorPalette="yellow" variant="solid">APRENDER É UMA AVENTURA</Badge><img className="login-children" src="/landing/criancas-tecnologia.png" alt="Crianças explorando tecnologia juntas em computadores" /><Box><Heading size="2xl">Explore, crie e conquiste</Heading><Text mt="2" opacity=".85">Materiais, desafios e conquistas para cada etapa da sua aprendizagem.</Text></Box></Stack></SimpleGrid></Flex>;
}
function Platform({ user, onLogout }) {
  const [route, setRoute] = useState({ page: user.role === "admin" ? "admin" : "home" });
  const navigate = (page, params = {}) => setRoute({ page, ...params });
  const student = user.role === "student";
  const navigation = user.role === "admin" ? [["admin", "⚙️", "Cadastros"], ["home", "📊", "Visão geral"], ["books", "📚", "Livros"]] : [["home", "🏠", "Início"], ["books", "📚", "Meus livros"], ...(student ? [["achievements", "🏅", "Conquistas"], ["attempts", "🧩", "Minhas provas"]] : [["classes", "👥", "Turmas"], ["performance", "📊", "Desempenho"]])];
  if (route.page === "material") return <MaterialScreen material={route.material} onBack={() => navigate("book", { book: route.book })} />;
  const activePage = ["book", "quiz", "sequences"].includes(route.page) ? "books" : route.page;
  let content;
  switch (route.page) {
    case "admin": content = <AdminPanel />; break;
    case "add-book": content = student ? <AddBook onBack={() => navigate("home")} onBooks={() => navigate("books")} /> : null; break;
    case "books": content = <Books navigate={navigate} />; break;
    case "book": content = <Book user={user} book={route.book} navigate={navigate} />; break;
    case "classes": content = <Classes navigate={navigate} />; break;
    case "performance": content = <Performance initialClass={route.classId} />; break;
    case "sequences": content = <Sequences user={user} chapter={route.chapter} book={route.book} navigate={navigate} />; break;
    case "quiz": content = <Quiz user={user} quizId={route.quizId} onBack={() => route.book ? navigate("book", { book: route.book }) : navigate("attempts")} />; break;
    case "achievements": content = <Achievements />; break;
    case "attempts": content = <Attempts navigate={navigate} />; break;
    default: content = user.role === "admin" ? <AdminOverview navigate={navigate} /> : <Home user={user} navigate={navigate} />;
  }
  return <Flex minH="100vh" bg="#f7f8fc" direction={{ base: "column", md: "row" }}><MobileNavigation logo={<Logo />} user={user} navigation={navigation} activePage={activePage} navigate={navigate} onLogout={onLogout} /><Box as="aside" display={{ base: "none", md: "flex" }} className="sidebar" w={{ base: "full", md: "240px" }} flexShrink="0" p="5"><Logo /><Stack as="nav" aria-label="Menu principal" gap="2" mt="8">{navigation.map(([page, icon, label]) => <Button className="sidebar-link" key={page} justifyContent="start" colorPalette="purple" variant={activePage === page ? "solid" : "ghost"} aria-current={activePage === page ? "page" : undefined} onClick={() => navigate(page)}><span className="sidebar-icon" aria-hidden="true">{icon}</span><span>{label}</span></Button>)}<Button className="sidebar-link" mt="4" variant="outline" onClick={onLogout}><span className="sidebar-icon" aria-hidden="true">🚪</span><span>Sair</span></Button></Stack></Box><Box flex="1" minW="0"><Flex display={{ base: "none", md: "flex" }} className="topbar" px="7" py="4" align="center" justify="space-between" gap="3" wrap="wrap"><Box><Text fontWeight="800">{user.name || user.login}</Text><Text fontSize="sm">{student ? "Estudante" : user.role === "teacher" ? "Professor" : "Administrador"}</Text></Box><Text fontSize="sm">🏫 {user.school?.name ?? "Sem escola vinculada"}</Text></Flex><Stack as="main" p={{ base: "4", lg: "8" }} gap="6" maxW="1500px" mx="auto" key={`${route.page}-${route.book?.id ?? ""}-${route.chapter?.id ?? ""}-${route.quizId ?? ""}`}>{content}</Stack></Box></Flex>;
}
export default function App() {
  const studentPortal = /^\/aluno\/?$/.test(window.location.pathname);
  const [user, setUser] = useState(null);
  const [showLogin, setShowLogin] = useState(window.location.hash === "#login");
  useEffect(() => { const update = () => setShowLogin(window.location.hash === "#login"); window.addEventListener("hashchange", update); return () => window.removeEventListener("hashchange", update); }, []);
  const [api] = useState(() => createApi({ onExpired: () => setUser(null) }));
  const [restoring, setRestoring] = useState(api.hasSession());
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!api.hasSession()) { setRestoring(false); return; }
    let active = true;
    setRestoring(true); setError("");
    api.request("me/").then(profile => { if (active) setUser(profile); }).catch(reason => { if (active && reason.name !== "AbortError") setError(reason.message); }).finally(() => { if (active) setRestoring(false); });
    return () => { active = false; };
  }, [api, revision]);
  if (restoring) return <Text role="status" p="8">Restaurando sua sessão…</Text>;
  if (error && api.hasSession()) return <Stack p="8"><Text role="alert">{error}</Text><Button onClick={() => setRevision(value => value + 1)}>Tentar novamente</Button><Button onClick={() => { api.logout(); setError(""); setUser(null); }}>Voltar ao login</Button></Stack>;
  return <ApiContext.Provider value={api}>{user ? <Platform key={user.id} user={user} onLogout={() => { api.logout(); setUser(null); if (!studentPortal) { window.location.hash = "#login"; setShowLogin(true); } }} /> : studentPortal ? <StudentPortal api={api} onLogin={profile => { setError(""); setUser(profile); }} /> : showLogin ? <Login onBack={() => { if (window.location.hostname === "plataforma.littlebigcoders.com.br") { window.location.assign("https://www.littlebigcoders.com.br/"); return; } window.location.hash = ""; setShowLogin(false); }} api={api} onLogin={profile => { setError(""); setUser(profile); window.history.replaceState(null, "", window.location.pathname + window.location.search); setShowLogin(false); }} /> : <LandingPage />}</ApiContext.Provider>;
}
