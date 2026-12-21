import { useState, useEffect } from "react";
import toast from "react-hot-toast";
import {
  Camera,
  FolderPlus,
  GitBranch,
  Layers,
  Plus,
} from "lucide-react";
import { useFormSubmit } from "../../hooks/useFormSubmit";
import { useList, useResource } from "../../hooks/useList";
import LoadState from "../../components/common/LoadState";
import { isNotFoundError } from "../../services/apiHelpers";
import { adminService } from "../../services";
import {
  Badge,
  Button,
  CardSkeleton,
  Checkbox,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  Pagination,
  Select,
  StatusBadge,
  Switch,
  TableActionMenu,
  Textarea,
} from "../../ds2/index";
import "../../ds2/FormStudio.css";

function normalizeTemplate(t) {
  const code = t.code_template || t.template_id || t.id;
  const rawDesc = typeof t.description === "string" ? t.description.trim() : "";
  return {
    id: code,
    code,
    name: t.name?.trim() && !/^TMPL_/i.test(t.name.trim()) ? t.name.trim() : "Biểu mẫu chưa đặt tên",
    description: rawDesc,
    version: t.version || t.phien_ban || null,
    is_active: String(t.is_active ?? "1") === "1" || t.is_active === true,
    sections: (t.sections || []).map((s, idx) => ({
      id: String(s.section_id ?? s.id ?? `SEC_${idx + 1}`),
      title: s.title || s.name || `Phần ${idx + 1}`,
      order: Number(s.order || idx + 1),
      filled_by: s.filled_by || "both",
      questions: (s.questions || []).map(q => ({
        id: String(q.question_id ?? q.id),
        content: q.question_text || q.content || "",
        type: q.type_question || q.type || "text",
        options: (q.options || []).map(o =>
          typeof o === "string" ? o : o.option_text || o.option_value || ""
        ),
        parent_question_id: q.parent_question_id || "",
        show_if_answer: q.show_if_answer || "",
        is_required: String(q.is_required ?? "0") === "1" || q.is_required === true,
      })),
    })),
  };
}

export default function FormBuilder() {
  const { params } = useList(5);
  return <TemplateEditor key={JSON.stringify([params.get("template"), params.get("page")])} />;
}

function TemplateEditor() {
  const { saving, submit } = useFormSubmit();
  const { params, page, limit, change } = useList(5);
  const list = useResource(signal => adminService.listTemplates({ page, limit, signal, silent: true }), [page, limit]);
  const total = list.data?.total || 0;
  const visible = (list.data?.items || []).map(normalizeTemplate);
  const requestedCode = params.get("template");
  const code = requestedCode ?? visible[0]?.code;
  const detail = useResource(async signal => {
    if (!code || code === "." || code === "..") return null;
    const result = await adminService.getTemplateDetail(encodeURIComponent(code), { signal, silent: true });
    if (!result) return null;
    const template = normalizeTemplate(result);
    return String(template.code) === String(code) ? template : null;
  }, [code]);
  const selectedTemplate = detail.data;
  const selectedIndex = Math.max(0, selectedTemplate?.sections.findIndex(sec => sec.id === params.get("section")) ?? 0);
  const setSelectedTemplate = tmpl => change({ template: tmpl.code, section: null, page });
  const loadTemplates = () => {
    list.retry();
    detail.retry();
  };

  useEffect(() => {
    if (list.data && page > Math.max(1, Math.ceil(total / limit))) {
      change({ page: Math.max(1, Math.ceil(total / limit)) }, true);
    }
  }, [list.data, page, total, limit, change]);

  const [confirmDelete, setConfirmDelete] = useState(null);
  const [deletingTarget, setDeletingTarget] = useState(false);

  const [showCreateTemplateModal, setShowCreateTemplateModal] = useState(false);
  const [showEditTemplateModal, setShowEditTemplateModal] = useState(false);
  const [showAddSectionModal, setShowAddSectionModal] = useState(false);
  const [showEditSectionModal, setShowEditSectionModal] = useState(false);
  const [selectedSection, setSelectedSection] = useState(null);

  const [showAddQuestionModal, setShowAddQuestionModal] = useState(false);
  const [showEditQuestionModal, setShowEditQuestionModal] = useState(false);
  const [selectedQuestion, setSelectedQuestion] = useState(null);
  const [targetSectionId, setTargetSectionId] = useState("");

  const [templateForm, setTemplateForm] = useState({ name: "", code: "", description: "", is_active: true });
  const [sectionForm, setSectionForm] = useState({ title: "", order: 1, filled_by: "both" });
  const [questionForm, setQuestionForm] = useState({
    content: "",
    type: "radio",
    options: "Có,Không",
    parent_question_id: "",
    show_if_answer: "",
    is_required: false,
  });

  const parseShowIfValue = (raw) => {
    if (!raw) return "";
    const text = String(raw).trim();
    if (text.startsWith("{")) {
      try {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed === "object") {
          return String(parsed.equals ?? parsed.value ?? parsed.answer ?? "").trim();
        }
      } catch {
        // Fallback to raw text
      }
    }
    return text;
  };

  const serializeShowIfValue = (parentId, val) => {
    if (!parentId) return null;
    const clean = String(val || "").trim();
    if (!clean) return null;
    return JSON.stringify({ equals: clean });
  };

  const handleCreateTemplate = async e => {
    e.preventDefault();
    const cleanCode = templateForm.code.trim().toUpperCase();
    if (!templateForm.name.trim() || !cleanCode) return;
    try {
      await adminService.createTemplate({
        code_template: cleanCode,
        name: templateForm.name.trim(),
        description: templateForm.description,
        is_active: templateForm.is_active ? "1" : "0",
      });
      const sectionCreated = await adminService
        .createSection(cleanCode, {
          title: "Thông tin lâm sàng cơ bản",
          name: "Thông tin lâm sàng cơ bản",
          order: "1",
          filled_by: "both",
        })
        .then(() => true, () => false);
      setShowCreateTemplateModal(false);
      setTemplateForm({ name: "", code: "", description: "", is_active: true });
      change({ template: cleanCode, section: null });
      if (sectionCreated) toast.success("Đã tạo biểu mẫu mới.");
      else toast.error("Đã tạo mẫu nhưng chưa thêm được phần đầu tiên.");
      loadTemplates();
    } catch {
      // Handled by interceptor
    }
  };

  const handleEditTemplate = async e => {
    e.preventDefault();
    if (!selectedTemplate) return;
    try {
      await adminService.updateTemplate(selectedTemplate.code, {
        name: templateForm.name.trim(),
        description: templateForm.description,
        is_active: templateForm.is_active ? "1" : "0",
      });
      setShowEditTemplateModal(false);
      toast.success("Đã cập nhật thông tin biểu mẫu!");
      loadTemplates();
    } catch {
      // Handled by interceptor
    }
  };

  const handleDeleteTemplate = tmpl => {
    if (total <= 1) {
      toast.error("Không thể xóa biểu mẫu cuối cùng của hệ thống!");
      return;
    }
    setConfirmDelete({
      kind: "template",
      id: tmpl.id,
      title: "Xác nhận xóa biểu mẫu",
      message: `Bạn có chắc chắn muốn xóa biểu mẫu "${tmpl.name}"?`,
    });
  };

  const handleOpenAddSection = () => {
    if (!selectedTemplate) return;
    setSectionForm({ title: "", order: selectedTemplate.sections.length + 1, filled_by: "both" });
    setShowAddSectionModal(true);
  };

  const handleAddSection = async e => {
    e.preventDefault();
    if (!selectedTemplate || !sectionForm.title.trim()) return;
    try {
      await adminService.createSection(selectedTemplate.code, {
        title: sectionForm.title.trim(),
        name: sectionForm.title.trim(),
        order: String(Number(sectionForm.order) || selectedTemplate.sections.length + 1),
        filled_by: sectionForm.filled_by,
      });
      setShowAddSectionModal(false);
      toast.success("Đã thêm phần mới!");
      loadTemplates();
    } catch {
      // Handled by interceptor
    }
  };

  const handleOpenEditSection = sec => {
    setSelectedSection(sec);
    setSectionForm({ title: sec.title, order: sec.order || 1, filled_by: sec.filled_by || "both" });
    setShowEditSectionModal(true);
  };

  const handleEditSection = async e => {
    e.preventDefault();
    if (!selectedTemplate || !selectedSection) return;
    try {
      await adminService.updateSection(selectedSection.id, {
        title: sectionForm.title.trim(),
        name: sectionForm.title.trim(),
        order: String(Number(sectionForm.order) || 1),
        filled_by: sectionForm.filled_by,
      });
      setShowEditSectionModal(false);
      toast.success("Đã cập nhật phần!");
      loadTemplates();
    } catch {
      // Handled by interceptor
    }
  };

  const handleDeleteSection = sec => {
    if (!selectedTemplate) return;
    if (selectedTemplate.sections.length <= 1) {
      toast.error("Biểu mẫu phải có ít nhất 1 phần!");
      return;
    }
    setConfirmDelete({
      kind: "section",
      id: sec.id,
      title: "Xác nhận xóa phần",
      message: `Xóa phần "${sec.title}" sẽ xóa các câu hỏi bên trong. Bạn có chắc chắn không?`,
    });
  };

  const handleOpenAddQuestion = secId => {
    if (!selectedTemplate) return;
    setTargetSectionId(secId || selectedTemplate.sections[0]?.id || "");
    setSelectedQuestion(null);
    setQuestionForm({
      content: "",
      type: "radio",
      options: "Có,Không",
      parent_question_id: "",
      show_if_answer: "",
      is_required: false,
    });
    setShowAddQuestionModal(true);
  };

  const isChoiceQuestionType = type => ["radio", "checkbox", "select", "multi_select", "multiselect"].includes(type);

  const buildOptionObjects = (type, optionsStr) => {
    if (!isChoiceQuestionType(type)) return undefined;
    return optionsStr
      .split(",")
      .map(s => s.trim())
      .filter(Boolean)
      .map((txt, idx) => ({ option_text: txt, option_value: txt, order: String(idx + 1) }));
  };

  const handleAddQuestion = async e => {
    e.preventDefault();
    if (!selectedTemplate || !questionForm.content.trim() || !targetSectionId) return;
    const targetSec = selectedTemplate.sections.find(s => String(s.id) === String(targetSectionId));
    const nextOrder = String((targetSec?.questions?.length || 0) + 1);
    const generatedCode = `Q_${Date.now()}`;
    const opts = buildOptionObjects(questionForm.type, questionForm.options);
    try {
      await adminService.createQuestion(targetSectionId, {
        question_id: generatedCode,
        question_text: questionForm.content.trim(),
        type_question: questionForm.type,
        order: nextOrder,
        is_required: questionForm.is_required ? "1" : "0",
        ...(opts !== undefined ? { options: opts } : {}),
        parent_question_id: questionForm.parent_question_id || null,
        show_if_answer: serializeShowIfValue(questionForm.parent_question_id, questionForm.show_if_answer),
      });
      setShowAddQuestionModal(false);
      toast.success("Đã tạo câu hỏi mới!");
      loadTemplates();
    } catch {
      // Handled by interceptor
    }
  };

  const handleOpenEditQuestion = (secId, q) => {
    setTargetSectionId(secId);
    setSelectedQuestion(q);
    setQuestionForm({
      content: q.content,
      type: q.type,
      options: (q.options || []).join(", "),
      parent_question_id: q.parent_question_id || "",
      show_if_answer: parseShowIfValue(q.show_if_answer),
      is_required: Boolean(q.is_required),
    });
    setShowEditQuestionModal(true);
  };

  const handleEditQuestion = async e => {
    e.preventDefault();
    if (!selectedTemplate || !selectedQuestion) return;
    const opts = buildOptionObjects(questionForm.type, questionForm.options);
    try {
      await adminService.updateQuestion(selectedQuestion.id, {
        question_text: questionForm.content.trim(),
        type_question: questionForm.type,
        is_required: questionForm.is_required ? "1" : "0",
        ...(opts !== undefined ? { options: opts } : {}),
        parent_question_id: questionForm.parent_question_id || null,
        show_if_answer: serializeShowIfValue(questionForm.parent_question_id, questionForm.show_if_answer),
      });
      setShowEditQuestionModal(false);
      toast.success("Đã cập nhật câu hỏi!");
      loadTemplates();
    } catch {
      // Handled by interceptor
    }
  };

  const handleDeleteQuestion = (_secId, q) => {
    if (!selectedTemplate) return;
    setConfirmDelete({
      kind: "question",
      id: q.id,
      title: "Xác nhận xóa câu hỏi",
      message: `Bạn có chắc chắn muốn xóa câu hỏi "${q.content}" khỏi biểu mẫu?`,
    });
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setDeletingTarget(true);
    try {
      if (confirmDelete.kind === "template") {
        await adminService.deleteTemplate(confirmDelete.id);
        change({ template: null, section: null, page }, true);
        toast.success("Đã xóa biểu mẫu.");
      } else if (confirmDelete.kind === "section") {
        await adminService.deleteSection(confirmDelete.id);
        toast.success("Đã xóa phần khỏi biểu mẫu!");
      } else {
        await adminService.deleteQuestion(confirmDelete.id);
        toast.success("Đã xóa câu hỏi khỏi biểu mẫu!");
      }
      setConfirmDelete(null);
      loadTemplates();
    } catch {
      // Handled by interceptor
    } finally {
      setDeletingTarget(false);
    }
  };

  const currentSection = selectedTemplate?.sections[selectedIndex];

  return (
    <div className="v2-studio">
      <header className="v2-studio-head">
        <h1>Biểu mẫu khám</h1>
        <Button
          variant="primary"
          leadingIcon={<Plus size={18} />}
          onClick={() => {
            setTemplateForm({ name: "", code: "", description: "", is_active: true });
            setShowCreateTemplateModal(true);
          }}
        >
          Tạo biểu mẫu
        </Button>
      </header>

      {list.loading ? (
        <CardSkeleton count={3} />
      ) : list.error ? (
        <LoadState {...list} />
      ) : !visible.length && requestedCode === null ? (
        <section className="v2-studio-panel">
          <EmptyState
            icon="document-text"
            title="Chưa có biểu mẫu"
            description="Chọn “Tạo biểu mẫu” để bắt đầu."
          />
        </section>
      ) : (
        <div className="v2-studio-layout">
          <aside className="v2-studio-panel">
            <div className="v2-studio-panel-head">
              <div className="v2-studio-list-title">
                <h2>Danh sách biểu mẫu</h2>
              </div>
            </div>

            <div className="v2-studio-templates">
              {visible.map(tmpl => (
                <button
                  key={tmpl.id}
                  type="button"
                  onClick={() => setSelectedTemplate(tmpl)}
                  aria-pressed={selectedTemplate?.id === tmpl.id}
                  className="v2-studio-tpl"
                >
                  <strong>{tmpl.name}</strong>
                  <div className="v2-studio-tpl-foot">
                    <StatusBadge
                      variant={tmpl.is_active ? "active" : "inactive"}
                      label={tmpl.is_active ? "Hoạt động" : "Tạm dừng"}
                      dot
                    />
                  </div>
                </button>
              ))}
            </div>

            {total > limit && (
              <Pagination
                totalItems={total}
                pageSize={limit}
                currentPage={page}
                onPageChange={next => change({ page: next, template: null, section: null })}
              />
            )}
          </aside>

          <section className="v2-studio-panel">
            {detail.loading || (detail.error && !isNotFoundError(detail.error)) ? (
              <LoadState {...detail} />
            ) : !selectedTemplate ? (
              <div role="alert" style={{ display: "grid", gap: 8 }}>
                <h2>Không tìm thấy biểu mẫu</h2>
                <p style={{ color: "var(--v2-muted)", fontSize: 14 }}>
                  {code ? `Không có biểu mẫu với mã “${code}”.` : "Thiếu mã biểu mẫu."} Chọn lại trong danh sách để tiếp tục.
                </p>
              </div>
            ) : (
              <>
                <div className="v2-studio-panel-head">
                  <div className="v2-studio-editor-title">
                    <h2>{selectedTemplate.name}</h2>
                    {selectedTemplate.version && <Badge variant="neutral">Phiên bản {selectedTemplate.version}</Badge>}
                  </div>
                  <div className="v2-studio-actions">
                    <Button variant="secondary" leadingIcon={<FolderPlus size={17} />} onClick={handleOpenAddSection}>
                      Thêm phần
                    </Button>
                    <TableActionMenu
                      title="Thao tác biểu mẫu"
                      items={[
                        { label: "Sửa thông tin biểu mẫu", icon: "edit", onClick: () => {
                          setTemplateForm({
                            name: selectedTemplate.name,
                            code: selectedTemplate.code,
                            description: selectedTemplate.description,
                            is_active: selectedTemplate.is_active,
                          });
                          setShowEditTemplateModal(true);
                        }},
                        { label: "Xóa biểu mẫu", icon: "trash", variant: "danger", onClick: () => handleDeleteTemplate(selectedTemplate) },
                      ]}
                    />
                  </div>
                </div>

                {selectedTemplate.sections.length === 0 ? (
                  <div className="v2-studio-empty-box">Thêm phần đầu tiên trước khi tạo câu hỏi.</div>
                ) : (
                  <>
                    {currentSection && (
                      <div className="v2-studio-section">
                        <div className="v2-studio-section-head">
                          <div className="v2-studio-section-title">
                            {selectedTemplate.sections.length > 1 ? (
                              <Select
                                aria-label="Phần đang xem"
                                value={currentSection.id}
                                onChange={event => change({ page, template: selectedTemplate.code, section: event.target.value })}
                                options={selectedTemplate.sections.map(sec => ({ value: sec.id, label: sec.title }))}
                              />
                            ) : (
                              <h3><Layers size={18} aria-hidden="true" />{currentSection.title}</h3>
                            )}
                          </div>
                          <div className="v2-studio-actions">
                            <Button
                              variant="primary"
                              leadingIcon={<Plus size={17} />}
                              aria-label={`Thêm câu hỏi vào ${currentSection.title}`}
                              onClick={() => handleOpenAddQuestion(currentSection.id)}
                            >
                              Thêm câu hỏi
                            </Button>
                            <TableActionMenu
                              title="Thao tác phần"
                              items={[
                                { label: "Sửa phần", icon: "edit", onClick: () => handleOpenEditSection(currentSection) },
                                { label: "Xóa phần", icon: "trash", variant: "danger", onClick: () => handleDeleteSection(currentSection) },
                              ]}
                            />
                          </div>
                        </div>

                        <div className="v2-studio-questions">
                          {currentSection.questions.length === 0 ? (
                            <div className="v2-studio-empty-box">
                              Phần này chưa có câu hỏi nào. Nhấn &ldquo;Thêm câu hỏi&rdquo; để tạo câu hỏi đầu tiên.
                            </div>
                          ) : (
                            (() => {
                              const allQs = selectedTemplate.sections.flatMap(s => s.questions);
                              const sectionIds = new Set(currentSection.questions.map(q => String(q.id)));
                              const byParent = new Map();
                              const roots = [];
                              for (const q of currentSection.questions) {
                                const pid = q.parent_question_id != null ? String(q.parent_question_id) : "";
                                if (pid && sectionIds.has(pid) && pid !== String(q.id)) {
                                  if (!byParent.has(pid)) byParent.set(pid, []);
                                  byParent.get(pid).push(q);
                                } else {
                                  roots.push(q);
                                }
                              }
                              const ordered = [];
                              const visited = new Set();
                              const walk = (q, depth) => {
                                if (visited.has(String(q.id))) return;
                                visited.add(String(q.id));
                                ordered.push({ q, depth });
                                for (const child of byParent.get(String(q.id)) || []) {
                                  walk(child, Math.min(depth + 1, 4));
                                }
                              };
                              roots.forEach(r => walk(r, 0));
                              currentSection.questions.forEach(q => walk(q, 0));

                              return ordered.map(({ q, depth }, qIdx) => {
                                const parentQ = q.parent_question_id
                                  ? allQs.find(pq => String(pq.id) === String(q.parent_question_id))
                                  : null;
                                return (
                                  <article
                                    key={q.id}
                                    className="v2-studio-question"
                                    style={
                                      depth > 0
                                        ? {
                                            marginLeft: `${depth * 28}px`,
                                            borderLeft: "3px solid var(--v2-teal-500, #00997a)",
                                          }
                                        : undefined
                                    }
                                  >
                                    <div className="v2-studio-q-head">
                                      <div className="v2-studio-q-title">
                                        <span className="v2-studio-q-index">
                                          {selectedIndex + 1}.{qIdx + 1}
                                        </span>
                                        {q.content}
                                      </div>
                                      <TableActionMenu
                                        title={`Thao tác câu hỏi ${selectedIndex + 1}.${qIdx + 1}`}
                                        items={[
                                          { label: "Sửa câu hỏi", icon: "edit", onClick: () => handleOpenEditQuestion(currentSection.id, q) },
                                          { label: "Xóa câu hỏi", icon: "trash", variant: "danger", onClick: () => handleDeleteQuestion(currentSection.id, q) },
                                        ]}
                                      />
                                    </div>

                                    {q.parent_question_id && (
                                      <div className="v2-studio-branch">
                                        <GitBranch size={15} aria-hidden="true" />
                                        <span>
                                          Chỉ hiện khi &ldquo;{parentQ ? parentQ.content : "câu hỏi trước"}&rdquo; = &ldquo;
                                          <strong>{parseShowIfValue(q.show_if_answer) || "(chưa đặt đáp án)"}</strong>&rdquo;
                                        </span>
                                      </div>
                                    )}

                                    <div className="v2-studio-preview-grid">
                                      {q.options && q.options.length > 0 ? (
                                        q.options.map((opt, oIdx) => (
                                          <label key={oIdx} className="v2-studio-preview-opt">
                                            <input
                                              type={q.type === "checkbox" ? "checkbox" : "radio"}
                                              name={`preview-${q.id}`}
                                              readOnly
                                            />
                                            <span>{opt}</span>
                                          </label>
                                        ))
                                      ) : q.type === "file_upload" ? (
                                        <div className="v2-studio-preview-file">
                                          <Camera size={17} aria-hidden="true" />
                                          <span>Ảnh tổn thương</span>
                                        </div>
                                      ) : (
                                        <div style={{ gridColumn: "1 / -1" }}>
                                          <Input
                                            type={q.type === "number" ? "number" : "text"}
                                          placeholder="Nhập nội dung câu trả lời..."
                                          disabled
                                          aria-label={`Xem trước ô trả lời cho câu ${selectedIndex + 1}.${qIdx + 1}`}
                                        />
                                      </div>
                                    )}
                                    </div>
                                  </article>
                                );
                              });
                            })()
                          )}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {/* Modal 1: Tạo biểu mẫu */}
      <Modal
        open={showCreateTemplateModal}
        onClose={() => setShowCreateTemplateModal(false)}
        title="Tạo biểu mẫu"
        size="md"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowCreateTemplateModal(false)}>
              Hủy
            </Button>
            <Button variant="primary" size="sm" type="submit" loading={saving} disabled={saving} form="fb-create-tmpl-form">
              Tạo biểu mẫu
            </Button>
          </>
        }
      >
        <form id="fb-create-tmpl-form" onSubmit={submit(handleCreateTemplate)} className="v2-studio-form">
          <Input
            id="fb-ct-name"
            label="Tên biểu mẫu"
            required
            value={templateForm.name}
            onChange={e => setTemplateForm({ ...templateForm, name: e.target.value })}
            placeholder="VD: Mẫu Khám Mày Đay Tái Khám"
          />
          <Input
            id="fb-ct-code"
            label="Mã định danh biểu mẫu"
            required
            value={templateForm.code}
            onChange={e => setTemplateForm({ ...templateForm, code: e.target.value })}
            placeholder="Ví dụ: TAI_KHAM"
          />
          <Textarea
            id="fb-ct-desc"
            label="Mô tả chuyên khoa"
            rows={3}
            value={templateForm.description}
            onChange={e => setTemplateForm({ ...templateForm, description: e.target.value })}
            placeholder="Mô tả mục đích sử dụng biểu mẫu..."
          />
          <Checkbox
            label="Kích hoạt sử dụng ngay"
            checked={templateForm.is_active}
            onChange={e => setTemplateForm({ ...templateForm, is_active: e.target.checked })}
          />
        </form>
      </Modal>

      {/* Modal 2: Sửa biểu mẫu */}
      <Modal
        open={showEditTemplateModal}
        onClose={() => setShowEditTemplateModal(false)}
        title="Sửa biểu mẫu"
        size="md"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowEditTemplateModal(false)}>
              Hủy
            </Button>
            <Button variant="primary" size="sm" type="submit" loading={saving} disabled={saving} form="fb-edit-tmpl-form">
              Lưu thay đổi
            </Button>
          </>
        }
      >
        <form id="fb-edit-tmpl-form" onSubmit={submit(handleEditTemplate)} className="v2-studio-form">
          <Input
            id="fb-et-name"
            label="Tên biểu mẫu"
            required
            value={templateForm.name}
            onChange={e => setTemplateForm({ ...templateForm, name: e.target.value })}
          />
          <Textarea
            id="fb-et-desc"
            label="Mô tả chuyên khoa"
            rows={3}
            value={templateForm.description}
            onChange={e => setTemplateForm({ ...templateForm, description: e.target.value })}
          />
          <Checkbox
            label="Kích hoạt biểu mẫu"
            checked={templateForm.is_active}
            onChange={e => setTemplateForm({ ...templateForm, is_active: e.target.checked })}
          />
        </form>
      </Modal>

      {/* Modal 3: Thêm / Sửa phần */}
      <Modal
        open={showAddSectionModal || showEditSectionModal}
        onClose={() => {
          setShowAddSectionModal(false);
          setShowEditSectionModal(false);
        }}
        title={showAddSectionModal ? "Thêm phần" : "Sửa phần"}
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setShowAddSectionModal(false);
                setShowEditSectionModal(false);
              }}
            >
              Hủy
            </Button>
            <Button variant="primary" size="sm" type="submit" loading={saving} disabled={saving} form="fb-section-form">
              {showAddSectionModal ? "Tạo phần" : "Lưu phần"}
            </Button>
          </>
        }
      >
        <form
          id="fb-section-form"
          onSubmit={submit(showAddSectionModal ? handleAddSection : handleEditSection)}
          className="v2-studio-form"
        >
          <Input
            id="fb-sec-title"
            label="Tên phần"
            required
            value={sectionForm.title}
            onChange={e => setSectionForm({ ...sectionForm, title: e.target.value })}
            placeholder="VD: Khám Thực Thể & Dị Nguyên"
          />
          <div className="v2-studio-form-row">
            <Input
              id="fb-sec-order"
              label="Thứ tự hiển thị"
              type="number"
              inputMode="numeric"
              min={1}
              value={sectionForm.order}
              onChange={e => setSectionForm({ ...sectionForm, order: e.target.value })}
            />
            <Select
              id="fb-sec-role"
              label="Đối tượng điền"
              value={sectionForm.filled_by}
              onChange={e => setSectionForm({ ...sectionForm, filled_by: e.target.value })}
              options={[
                { value: "patient", label: "Bệnh nhân" },
                { value: "doctor", label: "Bác sĩ" },
                { value: "both", label: "Cả hai bên" },
              ]}
            />
          </div>
        </form>
      </Modal>

      {/* Modal 4: Thêm / Sửa câu hỏi */}
      <Modal
        open={(showAddQuestionModal || showEditQuestionModal) && Boolean(selectedTemplate)}
        onClose={() => {
          setShowAddQuestionModal(false);
          setShowEditQuestionModal(false);
        }}
        title={showAddQuestionModal ? "Thêm câu hỏi" : "Sửa câu hỏi"}
        size="lg"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setShowAddQuestionModal(false);
                setShowEditQuestionModal(false);
              }}
            >
              Hủy
            </Button>
            <Button variant="primary" size="sm" type="submit" loading={saving} disabled={saving} form="fb-question-form">
              {showAddQuestionModal ? "Thêm câu hỏi" : "Lưu câu hỏi"}
            </Button>
          </>
        }
      >
        {selectedTemplate && (
          <form
            id="fb-question-form"
            onSubmit={submit(showAddQuestionModal ? handleAddQuestion : handleEditQuestion)}
            className="v2-studio-form"
          >
            <Input
              id="fb-q-content"
              label="Nội dung câu hỏi"
              required
              value={questionForm.content}
              onChange={e => setQuestionForm({ ...questionForm, content: e.target.value })}
              placeholder="VD: Nốt sẩn phù có tồn tại trên 24 giờ không?"
            />
            <div className="v2-studio-form-row">
              <Select
                id="fb-q-type"
                label="Kiểu câu trả lời"
                value={questionForm.type}
                onChange={e => setQuestionForm({ ...questionForm, type: e.target.value })}
                disabled={showEditQuestionModal}
                options={[
                  { value: "radio", label: "Chọn một đáp án" },
                  { value: "checkbox", label: "Chọn nhiều đáp án" },
                  { value: "select", label: "Danh sách thả xuống (Select)" },
                  { value: "text", label: "Nhập văn bản ngắn" },
                  { value: "textarea", label: "Nhập văn bản dài" },
                  { value: "number", label: "Nhập số định lượng" },
                  { value: "date", label: "Chọn ngày" },
                  { value: "file_upload", label: "Tải ảnh tổn thương" },
                ]}
              />
              <Select
                id="fb-q-sec"
                label="Phần đích"
                searchable
                value={targetSectionId}
                onChange={e => setTargetSectionId(e.target.value)}
                disabled={showEditQuestionModal}
                options={selectedTemplate.sections.map(sec => ({ value: sec.id, label: sec.title }))}
              />
            </div>

            <Switch
              id="fb-q-required"
              label="Bắt buộc bệnh nhân / bác sĩ phải trả lời"
              checked={Boolean(questionForm.is_required)}
              onChange={checked => setQuestionForm({ ...questionForm, is_required: checked })}
            />

            {isChoiceQuestionType(questionForm.type) && (
                <Input
                  id="fb-q-options"
                  label="Các lựa chọn (phân cách bằng dấu phẩy)"
                  required
                  value={questionForm.options}
                  onChange={e => setQuestionForm({ ...questionForm, options: e.target.value })}
                  placeholder="VD: Có, Không, Không rõ"
                />
              )}

            <div className="v2-studio-branch-box">
              <strong>
                <GitBranch size={15} aria-hidden="true" />
                Logic rẽ nhánh phụ thuộc
              </strong>
              <div className="v2-studio-form-row">
                <Select
                  id="fb-q-parent"
                  label="Phụ thuộc câu hỏi cha"
                  searchable
                  value={questionForm.parent_question_id}
                  onChange={e => setQuestionForm({ ...questionForm, parent_question_id: e.target.value, show_if_answer: "" })}
                  options={[
                    { value: "", label: "(Không phụ thuộc - luôn hiện)" },
                    ...selectedTemplate.sections
                      .flatMap(s => s.questions)
                      .filter(q => q.id !== selectedQuestion?.id)
                      .map(q => ({
                        value: q.id,
                        label: q.content.length > 35 ? `${q.content.slice(0, 35)}...` : q.content,
                      })),
                  ]}
                />
                {(() => {
                  const selectedParent = selectedTemplate.sections
                    .flatMap(s => s.questions)
                    .find(q => String(q.id) === String(questionForm.parent_question_id));
                  const parentOpts = selectedParent?.options || [];
                  if (questionForm.parent_question_id && parentOpts.length > 0) {
                    return (
                      <Select
                        id="fb-q-cond"
                        label="Hiện khi đáp án cha là"
                        searchable
                        required
                        value={questionForm.show_if_answer}
                        onChange={e => setQuestionForm({ ...questionForm, show_if_answer: e.target.value })}
                        options={[
                          { value: "", label: "Chọn đáp án kích hoạt" },
                          ...parentOpts.map(opt => ({ value: opt, label: opt })),
                        ]}
                      />
                    );
                  }
                  return (
                    <Input
                      id="fb-q-cond"
                      label="Hiện khi đáp án cha là"
                      value={questionForm.show_if_answer}
                      onChange={e => setQuestionForm({ ...questionForm, show_if_answer: e.target.value })}
                      placeholder="VD: Có"
                      required={Boolean(questionForm.parent_question_id)}
                      disabled={!questionForm.parent_question_id}
                    />
                  );
                })()}
              </div>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        onConfirm={handleConfirmDelete}
        title={confirmDelete?.title || "Xác nhận xóa"}
        message={confirmDelete?.message || ""}
        confirmLabel="Xác nhận xóa"
        cancelLabel="Hủy bỏ"
        variant="destructive"
        loading={deletingTarget}
      />
    </div>
  );
}
