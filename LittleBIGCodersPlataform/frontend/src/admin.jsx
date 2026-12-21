import React, { useState } from "react";
import { Badge, Box, Button, Flex, Heading, Input, SimpleGrid, Stack, Text, Textarea } from "@chakra-ui/react";
import { Empty, Field, PageTitle, Resource, useApi, useResource } from "./ui";
import { SequenceForm } from "./sequences";
import { EmbedInput } from "./EmbedInput";
import { QuestionImageInput } from "./QuestionImage";
import { SearchMultiSelect } from "./SearchMultiSelect";
import { AdminBookCodes } from "./AdminBookCodes";

const sections = [
  ["books", "📚", "Livros", "Cadastre capas e organize sua coleção"],
  ["printed-book-codes", "🎟️", "Códigos dos livros", "Gere códigos para impressão"],
  ["class-book-accesses", "🔑", "Acessos aos livros", "Libere livros para as turmas"],
  ["chapters", "📖", "Capítulos", "Estruture o conteúdo de cada livro"],
  ["sequences", "📝", "Sequências didáticas", "Planejamentos sugeridos por capítulo"],
  ["quizzes", "🧩", "Desafios", "Crie questões e marque as respostas corretas"],
  ["materials", "🎮", "Materiais", "Adicione leituras, vídeos e jogos"],
  ["schools", "🏫", "Escolas", "Cadastre a instituição"],
  ["teachers", "👨‍🏫", "Professores", "Vincule docentes à escola"],
  ["students", "🎓", "Estudantes", "Crie acessos dos alunos"],
  ["classes", "👥", "Turmas", "Organize professor e alunos"],
];

export function AdminPanel() {
  const api = useApi();
  const [section, setSection] = useState("books");
  const [mode, setMode] = useState("create");
  const [editing, setEditing] = useState(null);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const resources = {
    books: useResource("admin/books/"),
    "class-book-accesses": useResource("admin/class-book-accesses/"),
    chapters: useResource("admin/chapters/"),
    sequences: useResource("admin/sequences/"),
    quizzes: useResource("admin/quizzes/"),
    materials: useResource("admin/materials/"),
    schools: useResource("admin/schools/"),
    teachers: useResource("admin/teachers/"),
    students: useResource("admin/students/"),
    classes: useResource("admin/classes/"),
    knowledgeAreas: useResource("admin/knowledge-areas/"),
  };
  const reloadAll = () => Object.values(resources).forEach(resource => resource.reload());
  const active = sections.find(item => item[0] === section);
  function chooseSection(key) { setSection(key); setEditing(null); setSearch(""); setNotice(""); setError(""); }
  async function remove(item) {
    const label = item.name ?? item.title;
    const warning = ["materials", "quizzes"].includes(section) ? " O recurso será removido de todos os capítulos que o utilizam. Para desvincular apenas um capítulo, edite-o na aba Capítulos." : "";
    if (!window.confirm(`Remover “${label}”? Esta ação não pode ser desfeita.${warning}`)) return;
    setError(""); setNotice("");
    try { await api.request(`admin/${section}/${item.id}/`, { method: "DELETE" }); setEditing(null); setNotice(`${label} foi removido.`); reloadAll(); }
    catch (reason) { setError(reason.message); }
  }
  return <><Box className="admin-hero"><Badge colorPalette="yellow" variant="solid">PAINEL ADMINISTRATIVO</Badge><Heading size="3xl" mt="3">Crie livros e desafios para seus alunos</Heading><Text mt="2">Comece pelo livro, adicione os capítulos e crie os desafios com questões e alternativas. Gerencie também materiais, escolas e usuários.</Text></Box><SimpleGrid className="admin-steps" columns={{ base: 2, md: 4 }} gap="3">{sections.map(([key, icon, label]) => <button className={`admin-step ${section === key ? "active" : ""}`} key={key} onClick={() => chooseSection(key)}><span>{icon}</span><small>{key === "quizzes" ? "Questões e respostas" : "Cadastro e edição"}</small><strong>{label}</strong></button>)}</SimpleGrid>{section === "printed-book-codes" ? <AdminBookCodes /> : <><Flex className="admin-mode-switch" gap="2"><Button colorPalette="purple" variant={mode === "create" ? "solid" : "outline"} onClick={() => { setMode("create"); setEditing(null); }}>＋ Criar novo</Button><Button colorPalette="purple" variant={mode === "manage" ? "solid" : "outline"} onClick={() => setMode("manage")}>✏️ Visualizar e editar</Button></Flex>{notice && <Text role="status" color="green.700">✅ {notice}</Text>}{error && <Text role="alert" color="red.700">{error}</Text>}<SimpleGrid columns={{ base: 1, xl: 3 }} gap="5"><Box gridColumn={{ xl: "span 2" }}>{mode === "create" ? <CreateSection section={section} resources={resources} onCreated={() => { reloadAll(); setNotice("Cadastro criado com sucesso."); }} /> : editing ? <CreateSection section={section} resources={resources} editing={editing} onCreated={() => { reloadAll(); setNotice("Alterações salvas com sucesso."); setEditing(null); }} onCancel={() => setEditing(null)} /> : <Box className="content-card"><PageTitle title={`Editar ${active[2].toLowerCase()}`} subtitle="Selecione um cadastro na lista ao lado para abrir o formulário de edição." /><Text fontSize="6xl" mt="8" aria-hidden="true">{active[1]}</Text></Box>}</Box><Box className="content-card"><Heading size="lg">{active[1]} {active[2]} cadastrados</Heading><Text color="gray.600" fontSize="sm" mb="4">{mode === "manage" ? "Pesquise, edite ou remova um registro." : active[3]}</Text>{mode === "manage" && <Input mb="4" placeholder="Buscar por nome ou título" value={search} onChange={event => setSearch(event.target.value)} />}<Resource resource={resources[section]}>{items => { const filtered = items.filter(item => `${item.name ?? item.title} ${item.school_name ?? ""}`.toLowerCase().includes(search.toLowerCase())); return filtered.length ? <Stack gap="2" maxH="580px" overflowY="auto">{filtered.map(item => <Box className={`admin-record ${editing?.id === item.id ? "selected" : ""}`} key={item.id}>{item.cover_url && <img className="admin-cover-preview" src={item.cover_url} alt={`Capa de ${item.title}`} />}<Text fontWeight="800">{item.name ?? item.title}</Text><Text fontSize="xs" color="gray.600">#{item.id} {item.school_name ? `· ${item.school_name}` : item.book_title ? `· ${item.book_title}` : item.chapter_title ? `· ${item.chapter_title}` : ""}</Text>{mode === "manage" && <Flex gap="2" mt="3"><Button size="sm" colorPalette="purple" variant="outline" onClick={() => setEditing(item)}>Editar</Button><Button size="sm" colorPalette="red" variant="outline" onClick={() => remove(item)}>Remover</Button></Flex>}</Box>)}</Stack> : <Empty>Nenhum registro encontrado.</Empty>; }}</Resource></Box></SimpleGrid></>}</>;
}

export function AdminOverview({ navigate }) {
  const dashboard = useResource("dashboard/");
  return <><Box className="admin-hero"><Badge colorPalette="yellow" variant="solid">VISÃO EXECUTIVA</Badge><Heading size="3xl" mt="3">Panorama da plataforma</Heading><Text mt="2">Indicadores consolidados de escolas, usuários, conteúdo e aprendizagem.</Text><Button mt="5" onClick={() => navigate("admin")}>Abrir central de cadastros</Button></Box><Resource resource={dashboard}>{data => <><SimpleGrid columns={{ base: 2, md: 3, xl: 5 }} gap="4">{[["🏫", "Escolas", data.totals.schools], ["👨‍🏫", "Professores", data.totals.teachers], ["🎓", "Estudantes", data.totals.students], ["👥", "Turmas", data.totals.classes], ["📚", "Livros ativos", data.totals.active_books]].map(([icon, label, value]) => <Box className="bi-kpi" key={label}><Box className="metric-icon">{icon}</Box><Text mt="3" color="gray.600">{label}</Text><Heading size="2xl">{value}</Heading></Box>)}</SimpleGrid><SimpleGrid columns={{ base: 1, md: 3 }} gap="4">{[["📖 Estrutura de conteúdo", `${data.totals.chapters} capítulos`, `${data.totals.materials} materiais cadastrados`], ["🧩 Avaliações", data.totals.quizzes, `${data.totals.completed_attempts} tentativas concluídas`], ["✅ Conclusão global", `${data.metrics.completion}%`, `${data.metrics.completed} de ${data.metrics.proposed} provas atribuídas`]].map(([label, value, detail]) => <Box className="content-card" key={label}><Text fontWeight="800">{label}</Text><Heading size="xl" my="2">{value}</Heading><Text color="gray.600">{detail}</Text></Box>)}</SimpleGrid><SimpleGrid columns={{ base: 1, xl: 2 }} gap="5"><AdminBars title="Desempenho por escola" rows={data.schools.map(item => ({ label: item.name, value: item.score, detail: `${item.students} alunos · ${item.classes} turmas` }))} /><AdminBars title="Desempenho por livro" rows={data.books.map(item => ({ label: item.title, value: item.score, detail: `${item.active_students} alunos com prova concluída` }))} /></SimpleGrid><Box className="content-card overflow-table"><Heading size="lg" mb="4">Operação por escola</Heading>{data.schools.length ? <table><thead><tr><th>Escola</th><th>Professores</th><th>Estudantes</th><th>Turmas</th><th>Conclusão</th><th>Acertos</th></tr></thead><tbody>{data.schools.map(school => <tr key={school.id}><td>{school.name}</td><td>{school.teachers}</td><td>{school.students}</td><td>{school.classes}</td><td>{school.completion}%</td><td>{school.score == null ? "—" : `${school.score}%`}</td></tr>)}</tbody></table> : <Empty>Nenhuma escola cadastrada.</Empty>}</Box><Box className="content-card"><Heading size="lg">Evolução recente</Heading><Text color="gray.600" mb="5">Média de acertos nas respostas concluídas nos últimos meses com atividade.</Text>{data.monthly_performance.length ? <Flex className="admin-month-chart" align="end" gap="4">{data.monthly_performance.map(month => <Box key={month.month} flex="1" textAlign="center"><Text fontSize="xs">{month.score == null ? "—" : `${month.score}%`}</Text><Box className="admin-month-bar" h={`${Math.max(8, month.score ?? 0)}px`} /><Text fontSize="xs">{new Date(month.month).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" })}</Text></Box>)}</Flex> : <Empty>Ainda não há resultados mensais.</Empty>}</Box></>}</Resource></>;
}

function AdminBars({ title, rows }) {
  return <Box className="content-card"><Heading size="lg" mb="5">{title}</Heading><Stack gap="4">{rows.length ? rows.map(row => <Box key={row.label}><Flex justify="space-between"><Text fontWeight="700">{row.label}</Text><Text>{row.value == null ? "—" : `${row.value}%`}</Text></Flex><Box className="bi-bar-track" mt="2"><Box className="bi-bar-score" w={`${Math.min(100, Math.max(0, row.value ?? 0))}%`} /></Box><Text fontSize="xs" color="gray.600" mt="1">{row.detail}</Text></Box>) : <Text color="gray.600">Sem dados para comparar.</Text>}</Stack></Box>;
}

function CreateSection({ section, resources, onCreated, editing = null, onCancel }) {
  const labels = Object.fromEntries(sections.map(([key, icon, label]) => [key, `${icon} Novo cadastro · ${label}`]));
  const defaults = {
    "class-book-accesses": { class_group: "", book: "", valid_from: "", valid_until: "", active: true },
    schools: { name: "", city: "", state: "" },
    teachers: { name: "", login: "", email: "", password: "", school: "" },
    students: { name: "", login: "", email: "", password: "", school: "", grade: "", is_individual_customer: false },
    classes: { name: "", year: new Date().getFullYear(), school: "", teacher: "", student_ids: [] },
    books: { title: "", school_year: "", edition: "", description: "", active: true, teacher_ids: [], class_ids: [], cover_file: null },
    chapters: { book: "", number: 1, title: "", description: "", material_ids: [] },
    materials: { chapters: [], title: "", type: "text", url: "", content: "", teacher_only: false, knowledge_areas: [] },
  };
  if (section === "quizzes") return <QuizForm resources={resources} onCreated={onCreated} editing={editing} onCancel={onCancel} />;
  if (section === "sequences") return <AdminSequenceForm key={editing?.id ?? "new-sequence"} resources={resources} editing={editing} onCreated={onCreated} onCancel={onCancel} />;
  const initial = editing ? { ...defaults[section], ...editing, password: "" } : defaults[section];
  return <BasicForm key={`${section}-${editing?.id ?? "new"}`} title={editing ? `✏️ Editar · ${editing.name ?? editing.title}` : labels[section]} endpoint={`admin/${section}/`} initial={initial} editing={editing} onCreated={onCreated} onCancel={onCancel}>{({ form, set }) => <Fields section={section} form={form} set={set} resources={resources} editing={Boolean(editing)} />}</BasicForm>;
}

function AdminSequenceForm({ resources, editing, onCreated, onCancel }) {
  const [bookId, setBookId] = useState(String(editing?.book_id ?? ""));
  const [chapterId, setChapterId] = useState(String(editing?.chapter ?? ""));
  const [revision, setRevision] = useState(0);
  return <SequenceForm key={revision} sequence={editing ?? {}} chapter={chapterId} apiPath="admin/sequences/" onCancel={onCancel} onSaved={() => { if (!editing) setRevision(value => value + 1); onCreated(); }}>
    <Text color="gray.600">A sequência será disponibilizada como sugestão aos professores com acesso ao livro. Eles poderão copiar e personalizar o planejamento.</Text>
    <Resource resource={resources.books}>{books => <Field label="Livro *"><select required value={bookId} onChange={event => { setBookId(event.target.value); setChapterId(""); }}><option value="">Selecione o livro</option>{books.map(book => <option key={book.id} value={book.id}>{book.title} · {book.school_year}</option>)}</select></Field>}</Resource>
    <Resource resource={resources.chapters}>{chapters => <Box><Field label="Capítulo *"><select required disabled={!bookId} value={chapterId} onChange={event => setChapterId(event.target.value)}><option value="">Selecione o capítulo</option>{chapters.filter(chapter => String(chapter.book) === bookId).map(chapter => <option key={chapter.id} value={chapter.id}>{chapter.number}. {chapter.title}</option>)}</select></Field>{bookId && !chapters.some(chapter => String(chapter.book) === bookId) && <Text color="orange.700">Cadastre um capítulo para este livro na aba Capítulos.</Text>}</Box>}</Resource>
  </SequenceForm>;
}

function BasicForm({ title, endpoint, initial, editing, onCreated, onCancel, children }) {
  const api = useApi();
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const set = (field, value) => setForm(current => ({ ...current, [field]: typeof value === "function" ? value(current[field]) : value }));
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      let body = { ...form };
      delete body.cover_url;
      delete body.cover_file;
      if (editing && ["admin/materials/", "admin/quizzes/"].includes(endpoint)) delete body.chapters;
      if (endpoint === "admin/quizzes/") {
        if (editing?.has_attempts) delete body.questions;
        else body.questions = form.questions.map((question, index) => ({
          ...question, order: index + 1,
          alternatives: question.alternatives.map((alternative, position) => ({ ...alternative, order: position + 1 })),
        }));
      }
      if (form.cover_file instanceof File) {
        body = new FormData();
        Object.entries(form).forEach(([key, value]) => {
          if (key === "cover_file" || key === "cover_url" || key === "id") return;
          if (Array.isArray(value)) value.forEach(item => body.append(key, item));
          else body.append(key, typeof value === "boolean" ? String(value) : value ?? "");
        });
        body.append("cover", form.cover_file);
      }
      await api.request(editing ? `${endpoint}${editing.id}/` : endpoint, { method: editing ? (endpoint === "admin/quizzes/" ? "PATCH" : "PUT") : "POST", body });
      if (!editing) setForm(initial); setMessage(editing ? "Alterações salvas." : "Cadastro criado com sucesso."); onCreated();
    }
    catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }
  return <Box className="content-card admin-form"><Box as="form" onSubmit={submit}><fieldset disabled={busy}><Stack gap="5"><PageTitle title={title} subtitle="Os campos com * são obrigatórios." />{children({ form, set })}{error && <Text role="alert" color="red.700">{error}</Text>}{message && <Text role="status" color="green.700">✅ {message}</Text>}<Flex gap="3"><Button type="submit" colorPalette="purple" size="lg" loading={busy}>{editing ? "Salvar alterações" : "Salvar cadastro"}</Button>{editing && <Button size="lg" variant="ghost" onClick={onCancel}>Cancelar</Button>}</Flex></Stack></fieldset></Box></Box>;
}

function Fields({ section, form, set, resources, editing }) {
  const input = (field, label, props = {}) => <Field label={label} required={props.required} {...props} value={form[field]} onChange={event => set(field, event.target.value)} />;
  const select = (field, label, resource, placeholder, filter = () => true) => <Resource resource={resources[resource]}>{items => <Field label={label}><select required value={form[field]} onChange={event => set(field, event.target.value)}><option value="">{placeholder}</option>{items.filter(filter).map(item => <option key={item.id} value={item.id}>{item.name ?? item.title}</option>)}</select></Field>}</Resource>;
  if (section === "class-book-accesses") return <>
    <Text color="gray.600">O livro ficará disponível para todos os alunos matriculados na turma durante a validade. Novos alunos recebem acesso automaticamente; quem sair da turma perde este vínculo. Acessos individuais ou por outras turmas são preservados.</Text>
    <Resource resource={resources.classes}>{groups => <Field label="Turma *"><select required value={form.class_group} onChange={event => set("class_group", event.target.value)}><option value="">Selecione a turma</option>{groups.map(group => <option key={group.id} value={group.id}>{group.name} · {group.year} · {group.school_name} ({group.students_count} alunos)</option>)}</select></Field>}</Resource>
    {select("book", "Livro *", "books", "Selecione o livro")}
    <SimpleGrid columns={{ base: 1, md: 2 }} gap="4">{input("valid_from", "Início da validade *", { type: "date", required: true })}{input("valid_until", "Fim da validade *", { type: "date", required: true, min: form.valid_from || undefined })}</SimpleGrid>
    <Check label="Acesso ativo" checked={form.active} onChange={value => set("active", value)} />
    <Text fontSize="sm" color="gray.600">O livro também precisa estar ativo. Para renovar, edite o acesso existente. Desativar ou remover este vínculo não apaga as respostas dos alunos.</Text>
  </>;
  if (section === "schools") return <SimpleGrid columns={{ base: 1, md: 2 }} gap="4">{input("name", "Nome da escola *", { required: true })}{input("city", "Cidade")}{input("state", "UF", { maxLength: 2 })}</SimpleGrid>;
  if (section === "teachers" || section === "students") return <><SimpleGrid columns={{ base: 1, md: 2 }} gap="4">{input("name", "Nome completo *", { required: true })}{input("login", "Login *", { required: true })}{input("email", "E-mail", { type: "email" })}{input("password", editing ? "Nova senha (deixe vazio para manter)" : "Senha inicial *", { required: !editing, type: "password", minLength: 8 })}{select("school", "Escola *", "schools", "Selecione a escola")}{section === "students" && input("grade", "Ano/série")}</SimpleGrid>{section === "students" && <Check label="Cliente individual" checked={form.is_individual_customer} onChange={value => set("is_individual_customer", value)} />}</>;
  if (section === "classes") return <><SimpleGrid columns={{ base: 1, md: 2 }} gap="4">{input("name", "Nome da turma *", { required: true })}{input("year", "Ano letivo *", { required: true, type: "number", min: 2000 })}{select("school", "Escola *", "schools", "Selecione a escola")}{select("teacher", "Professor *", "teachers", "Selecione o professor", item => !form.school || String(item.school) === String(form.school))}</SimpleGrid><Multi label="Estudantes da turma" items={resources.students.data ?? []} value={form.student_ids} onChange={value => set("student_ids", value)} filter={item => !form.school || String(item.school) === String(form.school)} /></>;
  if (section === "books") return <>{input("title", "Título do livro *", { required: true })}<SimpleGrid columns={{ base: 1, md: 2 }} gap="4">{input("school_year", "Ano escolar *", { required: true })}{input("edition", "Edição")}</SimpleGrid><Field label="Descrição"><Textarea value={form.description} onChange={event => set("description", event.target.value)} /></Field><Field label="Imagem da capa (JPG, PNG ou WebP · até 5 MB)"><Input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => set("cover_file", event.target.files?.[0] ?? null)} /></Field>{form.cover_url && <img className="admin-cover-preview" src={form.cover_url} alt={`Capa atual de ${form.title}`} />}<SimpleGrid columns={{ base: 1, md: 2 }} gap="4"><Multi label="Professores com acesso" items={resources.teachers.data ?? []} value={form.teacher_ids} onChange={value => set("teacher_ids", value)} /><Multi label="Turmas que usarão o livro" items={resources.classes.data ?? []} value={form.class_ids} onChange={value => set("class_ids", value)} /></SimpleGrid><Check label="Livro ativo" checked={form.active} onChange={value => set("active", value)} /></>;
  if (section === "chapters") return <><Resource resource={resources.materials}>{materials => <><Multi label="Materiais e desafios deste capítulo" items={materials.map(material => ({ ...material, title: `${material.type === "quiz" ? "🧩" : "📎"} ${material.title}` }))} value={form.material_ids} onChange={value => set("material_ids", value)} /><Text fontSize="sm" color="gray.600">Selecione recursos existentes. Desmarcar remove somente o vínculo com este capítulo.</Text></>}</Resource>{select("book", "Livro *", "books", "Selecione o livro")}<SimpleGrid columns={{ base: 1, md: 3 }} gap="4"><Box>{input("number", "Número *", { required: true, type: "number", min: 1 })}</Box><Box gridColumn={{ md: "span 2" }}>{input("title", "Título do capítulo *", { required: true })}</Box></SimpleGrid><Field label="Descrição"><Textarea value={form.description} onChange={event => set("description", event.target.value)} /></Field></>;
  return <><Text color="gray.600">Cadastre o recurso aqui. Para utilizá-lo, vincule-o depois na aba Capítulos. Alterações no conteúdo valem para todos os capítulos que o utilizam.</Text>{input("title", "Título do material *", { required: true })}<SimpleGrid columns={{ base: 1, md: 2 }} gap="4"><Field label="Tipo"><select value={form.type} onChange={event => set("type", event.target.value)}><option value="text">Leitura</option><option value="video">Vídeo</option><option value="game">Jogo</option><option value="quiz">Prova</option><option value="answer_key">Gabarito</option></select></Field><Box>{input("url", "URL do recurso", { type: "url" })}<Text fontSize="sm" color="gray.600" mt="2">OneDrive: use Incorporar → Gerar e copie somente o endereço src do iframe. Links de Compartilhar podem não permitir incorporação.</Text></Box></SimpleGrid><EmbedInput material={form} onApply={value => set("url", value)} /><Field label="Conteúdo / orientações"><Textarea minH="150px" value={form.content} onChange={event => set("content", event.target.value)} /></Field><Check label="Visível somente para professores" checked={form.teacher_only} onChange={value => set("teacher_only", value)} /></>;
}


function Multi({ label, items, value, onChange, filter = () => true }) {
  return <SearchMultiSelect label={label} items={items} value={value} onChange={onChange} filter={filter} />;
}
function Check({ label, checked, onChange }) {
  return <label className="admin-check"><input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} /> {label}</label>;
}

function QuizForm({ resources, onCreated, editing, onCancel }) {
  const emptyQuestion = () => ({ statement: "", image: "", image_description: "", order: 1, knowledge_area: null, alternatives: [{ text: "", order: 1, is_correct: true }, { text: "", order: 2, is_correct: false }] });
  const initial = editing ? { ...editing } : { chapters: [], title: "", description: "", active: true, questions: [emptyQuestion()] };
  return <BasicForm key={editing?.id ?? "new-quiz"} title={editing ? `✏️ Editar desafio · ${editing.title}` : "🧩 Novo desafio"} endpoint="admin/quizzes/" initial={initial} editing={editing} onCreated={onCreated} onCancel={onCancel}>{({ form, set }) => {
    const updateQuestion = (index, updater) => set("questions", questions => questions.map((question, position) => position === index ? updater(question) : question));
    return <>
      <Text color="gray.600">Cadastre o recurso aqui. Para utilizá-lo, vincule-o depois na aba Capítulos. Alterações no conteúdo valem para todos os capítulos que o utilizam.</Text>
      <Field label="Título do desafio *" required value={form.title} onChange={event => set("title", event.target.value)} />
      <Field label="Orientações"><Textarea value={form.description} onChange={event => set("description", event.target.value)} /></Field>
      <Check label="Desafio ativo" checked={form.active} onChange={value => set("active", value)} />
      {editing?.has_attempts && <Text role="status" color="orange.700">Este desafio já possui tentativas. As questões estão protegidas; você pode editar o título, as orientações e a situação. Gerencie os vínculos na aba Capítulos.</Text>}
      <fieldset disabled={editing?.has_attempts}><Stack gap="5">
        {form.questions.map((question, questionIndex) => <Box className="question-editor" key={questionIndex}>
          <Flex justify="space-between" gap="3"><Heading size="md">Questão {questionIndex + 1}</Heading>{form.questions.length > 1 && <Button type="button" size="sm" variant="ghost" onClick={() => set("questions", form.questions.filter((_, index) => index !== questionIndex))}>Remover questão</Button>}</Flex>
          <Field label="Enunciado *"><Textarea required value={question.statement} onChange={event => updateQuestion(questionIndex, current => ({ ...current, statement: event.target.value }))} /></Field>
          <Resource resource={resources.knowledgeAreas}>{areas => <Field label="Área de conhecimento"><select value={question.knowledge_area ?? ""} onChange={event => updateQuestion(questionIndex, current => ({ ...current, knowledge_area: event.target.value ? Number(event.target.value) : null }))}><option value="">Sem área de conhecimento</option>{areas.map(area => <option key={area.id} value={area.id}>{area.name}</option>)}</select></Field>}</Resource>
          <Text fontSize="sm" color="gray.600">Os acertos nesta questão contribuem para as conquistas da área selecionada.</Text>
          <QuestionImageInput question={question} onChange={patch => updateQuestion(questionIndex, current => ({ ...current, ...patch }))} />
          <Text fontWeight="800">Alternativas · selecione a resposta correta</Text>
          {question.alternatives.map((alternative, alternativeIndex) => <Box key={alternativeIndex}><Flex gap="3" align="center">
            <input aria-label={`Marcar alternativa ${alternativeIndex + 1} como correta na questão ${questionIndex + 1}`} type="radio" name={`correct-${questionIndex}`} checked={alternative.is_correct} onChange={() => updateQuestion(questionIndex, current => ({ ...current, alternatives: current.alternatives.map((item, index) => ({ ...item, is_correct: index === alternativeIndex })) }))} />
            <Input required={!alternative.image} aria-label={`Alternativa ${alternativeIndex + 1} da questão ${questionIndex + 1}`} placeholder={`Alternativa ${alternativeIndex + 1}`} value={alternative.text} onChange={event => updateQuestion(questionIndex, current => ({ ...current, alternatives: current.alternatives.map((item, index) => index === alternativeIndex ? { ...item, text: event.target.value } : item) }))} />
            {question.alternatives.length > 2 && <Button type="button" variant="ghost" aria-label={`Remover alternativa ${alternativeIndex + 1}`} onClick={() => updateQuestion(questionIndex, current => {
              const remaining = current.alternatives.filter((_, index) => index !== alternativeIndex);
              return { ...current, alternatives: remaining.some(item => item.is_correct) ? remaining : remaining.map((item, index) => ({ ...item, is_correct: index === 0 })) };
            })}>×</Button>}
          </Flex><QuestionImageInput alternative question={alternative} onChange={patch => updateQuestion(questionIndex, current => ({ ...current, alternatives: current.alternatives.map((item, index) => index === alternativeIndex ? { ...item, ...patch } : item) }))} /></Box>)}
          <Button type="button" variant="outline" alignSelf="start" onClick={() => updateQuestion(questionIndex, current => ({ ...current, alternatives: [...current.alternatives, { text: "", is_correct: false }] }))}>＋ Adicionar alternativa</Button>
        </Box>)}
        <Button type="button" variant="outline" onClick={() => set("questions", [...form.questions, emptyQuestion()])}>＋ Adicionar questão</Button>
      </Stack></fieldset>
    </>;
  }}</BasicForm>;
}
