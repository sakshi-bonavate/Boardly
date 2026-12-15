import { useState, useRef, useEffect, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { io } from "socket.io-client";
import "@fortawesome/fontawesome-free/css/all.min.css";
import "./Home.css";
import Navbar from "../components/Navbar";
import StickyNote from "../components/StickyNote";
import BoardImage from "../components/BoardImage";
import LiveSessionModal from "../components/LiveSessionModal";
import { loadBoardImageFile } from "../utils/imageLoader";
import {
    API_BASE_URL,
    ACTIVE_BOARD_KEY,
    getLoggedInUser,
    getToken,
} from "../utils/auth";
import {
    findElementAt,
    redrawCanvas,
    serializeBoardElements,
    splitBoardElements,
    translateElement,
} from "../utils/canvasElements";

const generateId = (prefix = "el") =>
    typeof crypto !== "undefined" && crypto.randomUUID
        ? `${prefix}-${crypto.randomUUID().slice(0, 8)}`
        : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const upsertById = (arr, item) => {
    if (!item || !item.id) return arr;
    const idx = arr.findIndex((x) => x.id === item.id);
    if (idx >= 0) {
        const next = [...arr];
        next[idx] = item;
        return next;
    }
    return [...arr, item];
};

function Home({ onLogout }) {
    const location = useLocation();
    const navigate = useNavigate();

    const initialTemplate = location.state?.template || null;
    const initialBlank = Boolean(location.state?.blank);
    const initialSplit = initialTemplate
        ? splitBoardElements(initialTemplate.elements)
        : { canvasElements: [], notes: [], images: [] };

    const [theme, setTheme] = useState(
        () => localStorage.getItem("boardly_theme") || "light"
    );
    const [activeTool, setActiveTool] = useState("pen");
    const [strokeColor, setStrokeColor] = useState("#000000");
    const [brushSize, setBrushSize] = useState(5);
    const [strokeWidth, setStrokeWidth] = useState(2);
    const [strokeStyle, setStrokeStyle] = useState("solid");

    const [elements, setElements] = useState(initialSplit.canvasElements);
    const [notes, setNotes] = useState(initialSplit.notes);
    const [images, setImages] = useState(initialSplit.images || []);
    const [selectedNoteId, setSelectedNoteId] = useState(null);
    const [selectedImageId, setSelectedImageId] = useState(null);
    const [selectedElementId, setSelectedElementId] = useState(null);
    const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
    const [isPanning, setIsPanning] = useState(false);
    const [isHoveringElement, setIsHoveringElement] = useState(false);

    const [history, setHistory] = useState([
        {
            elements: initialSplit.canvasElements,
            notes: initialSplit.notes,
            images: initialSplit.images || [],
        },
    ]);
    const [historyStep, setHistoryStep] = useState(0);

    const [textInputPos, setTextInputPos] = useState(null);
    const [textDraft, setTextDraft] = useState("");

    const [currentBoard, setCurrentBoard] = useState({
        boardId: null,
        roomId: "room01",
        title: initialTemplate ? initialTemplate.title : "Untitled Board",
    });
    const [drafts, setDrafts] = useState([]);
    const [isDraftsLoading, setIsDraftsLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [toast, setToast] = useState(null);

    // Live collaboration states
    const [liveRoomId, setLiveRoomId] = useState(null);
    const [roomRole, setRoomRole] = useState("Editor");
    const [roomDetails, setRoomDetails] = useState(null);
    const [participants, setParticipants] = useState([]);
    const [remoteCursors, setRemoteCursors] = useState({});
    const [mySocketId, setMySocketId] = useState(null);
    const [liveModalOpen, setLiveModalOpen] = useState(false);

    const initialNavRef = useRef({
        hasTemplate: Boolean(initialTemplate),
        blank: initialBlank,
        boardId: location.state?.boardId || null,
    });

    const boardRef = useRef(null);
    const canvasRef = useRef(null);
    const socketRef = useRef(null);
    const textInputRef = useRef(null);

    const elementsRef = useRef(elements);
    const notesRef = useRef(notes);
    const imagesRef = useRef(images);
    const liveRoomIdRef = useRef(liveRoomId);
    const roomRoleRef = useRef(roomRole);
    const panOffsetRef = useRef(panOffset);
    const themeRef = useRef(theme);
    const selectedElementIdRef = useRef(selectedElementId);
    const textInputPosRef = useRef(textInputPos);
    const textDraftRef = useRef(textDraft);

    const isDrawing = useRef(false);
    const startPos = useRef({ x: 0, y: 0 });
    const panStartRef = useRef(null);
    const activeElementRef = useRef(null);
    const draggingElementRef = useRef(null);
    const remotePreviewsRef = useRef({});

    const lastCursorEmitRef = useRef(0);
    const lastPreviewEmitRef = useRef(0);
    const lastMoveEmitRef = useRef(0);

    useEffect(() => {
        elementsRef.current = elements;
    }, [elements]);

    useEffect(() => {
        notesRef.current = notes;
    }, [notes]);

    useEffect(() => {
        imagesRef.current = images;
    }, [images]);

    useEffect(() => {
        liveRoomIdRef.current = liveRoomId;
    }, [liveRoomId]);

    useEffect(() => {
        roomRoleRef.current = roomRole;
    }, [roomRole]);

    useEffect(() => {
        panOffsetRef.current = panOffset;
    }, [panOffset]);

    useEffect(() => {
        themeRef.current = theme;
        localStorage.setItem("boardly_theme", theme);
    }, [theme]);

    useEffect(() => {
        selectedElementIdRef.current = selectedElementId;
    }, [selectedElementId]);

    useEffect(() => {
        textInputPosRef.current = textInputPos;
    }, [textInputPos]);

    useEffect(() => {
        textDraftRef.current = textDraft;
    }, [textDraft]);

    const showToast = useCallback((message, type = "success") => {
        setToast({ message, type });
    }, []);

    useEffect(() => {
        if (!toast) return undefined;
        const timer = setTimeout(() => setToast(null), 2800);
        return () => clearTimeout(timer);
    }, [toast]);

    const getPreviewList = useCallback(() => {
        const list = Object.values(remotePreviewsRef.current);
        if (activeElementRef.current) {
            list.push(activeElementRef.current);
        }
        return list;
    }, []);

    const pushHistory = useCallback(
        (nextElements, nextNotes, nextImages = imagesRef.current) => {
            setHistory((prev) => {
                const sliced = prev.slice(0, historyStep + 1);
                sliced.push({
                    elements: nextElements,
                    notes: nextNotes,
                    images: nextImages,
                });
                return sliced;
            });
            setHistoryStep((prev) => prev + 1);
        },
        [historyStep]
    );

    const applyLoadedBoard = useCallback((board) => {
        const {
            canvasElements,
            notes: loadedNotes,
            images: loadedImages,
        } = splitBoardElements(board.elements);
        setElements(canvasElements);
        setNotes(loadedNotes);
        setImages(loadedImages);
        setSelectedNoteId(null);
        setSelectedImageId(null);
        setHistory([
            {
                elements: canvasElements,
                notes: loadedNotes,
                images: loadedImages,
            },
        ]);
        setHistoryStep(0);
        setCurrentBoard({
            boardId: board.boardId,
            roomId: board.roomId || "room01",
            title: board.title || "Untitled Board",
        });
        if (board.boardId) {
            localStorage.setItem(ACTIVE_BOARD_KEY, board.boardId);
        }
        if (liveRoomIdRef.current && socketRef.current?.connected) {
            socketRef.current.emit("live:elements-sync", {
                roomId: liveRoomIdRef.current,
                elements: canvasElements,
                notes: loadedNotes,
                images: loadedImages,
            });
        }
    }, []);

    const fetchDraftsHttp = useCallback(async (showLoading = false) => {
        const token = getToken();
        if (!token) return;
        if (showLoading) setIsDraftsLoading(true);
        try {
            const response = await fetch(`${API_BASE_URL}/boards`, {
                headers: { Authorization: `Bearer ${token}` },
            });
            const result = await response.json();
            if (response.ok && result.success) {
                setDrafts(result.boards || []);
            }
        } catch (err) {
            console.error("Failed to fetch drafts:", err);
        } finally {
            if (showLoading) setIsDraftsLoading(false);
        }
    }, []);

    const fetchRoomDetails = useCallback(async (targetRoomId) => {
        const token = getToken();
        if (!token || !targetRoomId) return;
        try {
            const res = await fetch(
                `${API_BASE_URL}/rooms/${encodeURIComponent(targetRoomId)}`,
                { headers: { Authorization: `Bearer ${token}` } }
            );
            const data = await res.json();
            if (res.ok && data?.success && data.room) {
                setRoomDetails(data.room);
            } else {
                setRoomDetails(null);
            }
        } catch {
            setRoomDetails(null);
        }
    }, []);

    const joinLiveRoom = useCallback(
        async (targetRoomOrInvite) => {
            let cleanTarget =
                typeof targetRoomOrInvite === "string"
                    ? targetRoomOrInvite.trim()
                    : "";
            if (!cleanTarget) {
                return { success: false, message: "Room or invitation code is required." };
            }

            // If user entered an invitation code/link (e.g. INV-XXXX or /invite/XXXX), validate via /rooms/join first
            if (
                /^INV-/i.test(cleanTarget) ||
                cleanTarget.includes("/invite/")
            ) {
                try {
                    const res = await fetch(`${API_BASE_URL}/rooms/join`, {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            Authorization: `Bearer ${getToken()}`,
                        },
                        body: JSON.stringify({ code: cleanTarget }),
                    });
                    const data = await res.json();
                    if (!res.ok || !data?.success || !data.room) {
                        return {
                            success: false,
                            message: data?.message || "Invalid invitation code or link.",
                        };
                    }
                    cleanTarget = data.room.roomId;
                } catch {
                    return {
                        success: false,
                        message: "Unable to validate invitation right now.",
                    };
                }
            }

            const socket = socketRef.current;
            if (!socket || !socket.connected) {
                return {
                    success: false,
                    message: "Not connected to server yet. Please try again in a moment.",
                };
            }

            const ack = await new Promise((resolve) => {
                socket.emit(
                    "live:join",
                    {
                        roomId: cleanTarget,
                        initialElements: elementsRef.current,
                        initialNotes: notesRef.current,
                        initialImages: imagesRef.current,
                    },
                    (res) => resolve(res)
                );
            });

            if (ack?.success) {
                setLiveRoomId(ack.roomId);
                setRoomRole(ack.role || "Editor");
                setParticipants(ack.participants || []);
                setRemoteCursors({});
                remotePreviewsRef.current = {};

                const syncedEls = Array.isArray(ack.elements) ? ack.elements : [];
                const syncedNotes = Array.isArray(ack.notes) ? ack.notes : [];
                const syncedImages = Array.isArray(ack.images) ? ack.images : [];
                setElements(syncedEls);
                setNotes(syncedNotes);
                setImages(syncedImages);
                setHistory([
                    {
                        elements: syncedEls,
                        notes: syncedNotes,
                        images: syncedImages,
                    },
                ]);
                setHistoryStep(0);
                setCurrentBoard((prev) => ({
                    boardId: ack.boardId || prev.boardId,
                    roomId: ack.roomId,
                    title: ack.roomName || prev.title,
                }));

                if (ack.roomName) {
                    fetchRoomDetails(ack.roomId);
                } else {
                    setRoomDetails(null);
                }

                navigate(`/home?room=${encodeURIComponent(ack.roomId)}`, {
                    replace: true,
                });
                showToast(
                    ack.roomName
                        ? `Opened "${ack.roomName}" (${ack.role})`
                        : `Joined live session: ${ack.roomId}`
                );
                return { success: true };
            }

            const errMessage = ack?.message || "Failed to join live session.";
            showToast(errMessage, "error");
            return {
                success: false,
                message: errMessage,
            };
        },
        [fetchRoomDetails, navigate, showToast]
    );

    const handleStartLive = useCallback(async () => {
        const roomCode = `live-${Math.floor(1000 + Math.random() * 9000)}`;
        return joinLiveRoom(roomCode);
    }, [joinLiveRoom]);

    const handleLeaveLive = useCallback(() => {
        const socket = socketRef.current;
        if (socket && socket.connected) {
            socket.emit("live:leave");
        }
        setLiveRoomId(null);
        setRoomRole("Editor");
        setRoomDetails(null);
        setParticipants([]);
        setRemoteCursors({});
        remotePreviewsRef.current = {};
        redrawCanvas(canvasRef.current, elementsRef.current, null, {
            panOffset: panOffsetRef.current,
            theme: themeRef.current,
        });
        navigate("/home", { replace: true });
        showToast("Left live session");
    }, [navigate, showToast]);

    const handleLoadDraft = useCallback(
        async (boardId) => {
            if (!boardId) return;
            const socket = socketRef.current;

            if (socket && socket.connected) {
                const loaded = await new Promise((resolve) => {
                    socket.emit("draft:load", { boardId }, (res) => resolve(res));
                });
                if (loaded?.success && loaded.board) {
                    applyLoadedBoard(loaded.board);
                    showToast(`Loaded "${loaded.board.title}"`);
                    return;
                }
            }

            const token = getToken();
            if (!token) return;
            try {
                const response = await fetch(
                    `${API_BASE_URL}/boards/${encodeURIComponent(boardId)}`,
                    {
                        headers: { Authorization: `Bearer ${token}` },
                    }
                );
                const result = await response.json();
                if (response.ok && result.success && result.board) {
                    applyLoadedBoard(result.board);
                    showToast(`Loaded "${result.board.title}"`);
                } else {
                    localStorage.removeItem(ACTIVE_BOARD_KEY);
                }
            } catch (err) {
                console.error("Failed to load draft:", err);
                showToast("Could not load draft", "error");
            }
        },
        [applyLoadedBoard, showToast]
    );

    const applyLoadedBoardRef = useRef(applyLoadedBoard);
    const getPreviewListRef = useRef(getPreviewList);
    const joinLiveRoomRef = useRef(joinLiveRoom);

    useEffect(() => {
        applyLoadedBoardRef.current = applyLoadedBoard;
    }, [applyLoadedBoard]);

    useEffect(() => {
        getPreviewListRef.current = getPreviewList;
    }, [getPreviewList]);

    useEffect(() => {
        joinLiveRoomRef.current = joinLiveRoom;
    }, [joinLiveRoom]);

    // Connect Socket.IO once on mount for drafts and live collaborative sessions
    useEffect(() => {
        const token = getToken();
        if (!token) return undefined;
        const user = getLoggedInUser();

        const socket = io(API_BASE_URL, {
            auth: { token, username: user?.username || "" },
        });
        socketRef.current = socket;

        socket.on("drafts:updated", (updatedDrafts) => {
            if (Array.isArray(updatedDrafts)) {
                setDrafts(updatedDrafts);
            }
        });

        socket.on("connect", () => {
            setMySocketId(socket.id);
            socket.emit("drafts:list", (res) => {
                if (res?.success && Array.isArray(res.drafts)) {
                    setDrafts(res.drafts);
                }
            });

            const params = new URLSearchParams(window.location.search);
            const urlRoom = params.get("room") || liveRoomIdRef.current;
            if (urlRoom && urlRoom.trim()) {
                joinLiveRoomRef.current(urlRoom.trim());
            }
        });

        socket.on("connect_error", (err) => {
            console.error("Socket.IO connect_error:", err.message);
            showToast(
                err.message?.includes("token")
                    ? "Session expired. Please log out and sign in again."
                    : "Live server connection failed.",
                "error"
            );
        });

        socket.on("live:permission-denied", ({ message }) => {
            showToast(message || "View-only access: editing disabled.", "error");
        });

        socket.on("live:participants", (list) => {
            if (Array.isArray(list)) {
                setParticipants(list);
            }
        });

        socket.on("live:cursor-move", ({ socketId, username, color, x, y }) => {
            if (!socketId) return;
            setRemoteCursors((prev) => ({
                ...prev,
                [socketId]: { socketId, username, color, x, y },
            }));
        });

        socket.on("live:cursor-remove", ({ socketId }) => {
            if (!socketId) return;
            setRemoteCursors((prev) => {
                if (!prev[socketId]) return prev;
                const next = { ...prev };
                delete next[socketId];
                return next;
            });
            if (remotePreviewsRef.current[socketId]) {
                delete remotePreviewsRef.current[socketId];
                redrawCanvas(
                    canvasRef.current,
                    elementsRef.current,
                    getPreviewListRef.current(),
                    { panOffset: panOffsetRef.current, theme: themeRef.current }
                );
            }
        });

        socket.on("live:draw-preview", ({ socketId, element }) => {
            if (!socketId || !element) return;
            remotePreviewsRef.current[socketId] = element;
            redrawCanvas(
                canvasRef.current,
                elementsRef.current,
                getPreviewListRef.current(),
                { panOffset: panOffsetRef.current, theme: themeRef.current }
            );
        });

        socket.on("live:draw-preview-clear", ({ socketId }) => {
            if (!socketId) return;
            if (remotePreviewsRef.current[socketId]) {
                delete remotePreviewsRef.current[socketId];
                redrawCanvas(
                    canvasRef.current,
                    elementsRef.current,
                    getPreviewListRef.current(),
                    { panOffset: panOffsetRef.current, theme: themeRef.current }
                );
            }
        });

        socket.on("live:element-add", ({ element }) => {
            if (!element) return;
            setElements((prev) => upsertById(prev, element));
        });

        socket.on("live:element-move", ({ element }) => {
            if (!element) return;
            setElements((prev) => upsertById(prev, element));
        });

        socket.on("live:elements-sync", ({ elements: syncedEls, notes: syncedNotes, images: syncedImages }) => {
            if (Array.isArray(syncedEls)) setElements(syncedEls);
            if (Array.isArray(syncedNotes)) setNotes(syncedNotes);
            if (Array.isArray(syncedImages)) setImages(syncedImages);
        });

        socket.on("live:image-add", ({ image }) => {
            if (!image) return;
            setImages((prev) => upsertById(prev, image));
        });

        socket.on("live:image-update", ({ id, patch }) => {
            if (!id || !patch) return;
            setImages((prev) =>
                prev.map((img) => (img.id === id ? { ...img, ...patch } : img))
            );
        });

        socket.on("live:image-delete", ({ id }) => {
            if (!id) return;
            setImages((prev) => prev.filter((img) => img.id !== id));
            setSelectedImageId((curr) => (curr === id ? null : curr));
        });

        socket.on("live:note-add", ({ note }) => {
            if (!note) return;
            setNotes((prev) => upsertById(prev, { ...note, autoFocus: false }));
        });

        socket.on("live:note-update", ({ id, patch }) => {
            if (!id || !patch) return;
            setNotes((prev) =>
                prev.map((n) => (n.id === id ? { ...n, ...patch } : n))
            );
        });

        socket.on("live:note-delete", ({ id }) => {
            if (!id) return;
            setNotes((prev) => prev.filter((n) => n.id !== id));
            setSelectedNoteId((curr) => (curr === id ? null : curr));
        });

        fetch(`${API_BASE_URL}/boards`, {
            headers: { Authorization: `Bearer ${token}` },
        })
            .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
            .then(({ ok, data }) => {
                if (ok && data?.success) {
                    setDrafts(data.boards || []);
                }
            })
            .catch((err) => {
                console.error("Failed to fetch drafts:", err);
            });

        const params = new URLSearchParams(window.location.search);
        const hasUrlRoom = Boolean(params.get("room"));
        const navInit = initialNavRef.current;
        const boardToRestore =
            !navInit.hasTemplate && !navInit.blank && !hasUrlRoom
                ? navInit.boardId || localStorage.getItem(ACTIVE_BOARD_KEY)
                : null;

        if (boardToRestore) {
            fetch(`${API_BASE_URL}/boards/${encodeURIComponent(boardToRestore)}`, {
                headers: { Authorization: `Bearer ${token}` },
            })
                .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
                .then(({ ok, data }) => {
                    if (ok && data?.success && data.board) {
                        applyLoadedBoardRef.current(data.board);
                    } else {
                        localStorage.removeItem(ACTIVE_BOARD_KEY);
                    }
                })
                .catch((err) => {
                    console.error("Failed to restore active board:", err);
                });
        }

        return () => {
            socket.disconnect();
            socketRef.current = null;
        };
    }, [showToast]);

    // Redraw canvas whenever elements, pan offset, selection, or theme change
    useEffect(() => {
        redrawCanvas(canvasRef.current, elements, getPreviewList(), {
            panOffset,
            selectedElementId: activeTool === "select" ? selectedElementId : null,
            theme,
        });
    }, [activeTool, elements, getPreviewList, panOffset, selectedElementId, theme]);

    // Handle canvas resize while preserving vector drawings crisply
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return undefined;

        const resizeCanvas = () => {
            const rect = canvas.parentElement.getBoundingClientRect();
            canvas.width = rect.width;
            canvas.height = rect.height;
            redrawCanvas(canvas, elementsRef.current, getPreviewList(), {
                panOffset: panOffsetRef.current,
                selectedElementId: selectedElementIdRef.current,
                theme: themeRef.current,
            });
        };

        resizeCanvas();
        window.addEventListener("resize", resizeCanvas);
        return () => window.removeEventListener("resize", resizeCanvas);
    }, [getPreviewList]);

    useEffect(() => {
        if (textInputPos && textInputRef.current) {
            textInputRef.current.focus();
        }
    }, [textInputPos]);

    const getClientPoint = (e) => ({
        clientX: e.touches ? e.touches[0].clientX : e.clientX,
        clientY: e.touches ? e.touches[0].clientY : e.clientY,
    });

    const getCoordinates = (e) => {
        const board = boardRef.current;
        if (!board) return { x: 0, y: 0 };
        const rect = board.getBoundingClientRect();
        const { clientX, clientY } = getClientPoint(e);

        return {
            x: clientX - rect.left - panOffsetRef.current.x,
            y: clientY - rect.top - panOffsetRef.current.y,
        };
    };

    const emitCursorPosition = (e) => {
        const roomId = liveRoomIdRef.current;
        const socket = socketRef.current;
        if (!roomId || !socket || !socket.connected) return;

        const now = Date.now();
        if (now - lastCursorEmitRef.current < 30) return;
        lastCursorEmitRef.current = now;

        const { x, y } = getCoordinates(e);
        socket.emit("live:cursor-move", {
            roomId,
            x: Math.round(x),
            y: Math.round(y),
        });
    };

    const handleSelectNote = useCallback((id) => {
        setSelectedNoteId(id);
        setSelectedImageId(null);
        setSelectedElementId(null);
        const currentNotes = notesRef.current;
        const maxZ = currentNotes.reduce((max, n) => Math.max(max, n.zIndex), 10);
        const target = currentNotes.find((n) => n.id === id);
        if (!target || target.zIndex >= maxZ) return;

        const nextZ = maxZ + 1;
        setNotes((prev) =>
            prev.map((n) => (n.id === id ? { ...n, zIndex: nextZ } : n))
        );
        if (liveRoomIdRef.current && socketRef.current?.connected) {
            socketRef.current.emit("live:note-update", {
                roomId: liveRoomIdRef.current,
                id,
                patch: { zIndex: nextZ },
            });
        }
    }, []);

    const handleUpdateNote = useCallback((id, patch) => {
        if (roomRoleRef.current === "Viewer") return;
        setNotes((prev) =>
            prev.map((note) => (note.id === id ? { ...note, ...patch } : note))
        );
        const syncPatch = { ...patch };
        delete syncPatch.autoFocus;
        if (
            Object.keys(syncPatch).length > 0 &&
            liveRoomIdRef.current &&
            socketRef.current?.connected
        ) {
            socketRef.current.emit("live:note-update", {
                roomId: liveRoomIdRef.current,
                id,
                patch: syncPatch,
            });
        }
    }, []);

    const handleSelectImage = useCallback((id) => {
        setSelectedImageId(id);
        setSelectedNoteId(null);
        setSelectedElementId(null);
        const currentImages = imagesRef.current;
        const maxZ = currentImages.reduce((max, img) => Math.max(max, img.zIndex || 6), 6);
        const target = currentImages.find((img) => img.id === id);
        if (!target || (target.zIndex || 6) >= maxZ) return;

        const nextZ = maxZ + 1;
        setImages((prev) =>
            prev.map((img) => (img.id === id ? { ...img, zIndex: nextZ } : img))
        );
        if (liveRoomIdRef.current && socketRef.current?.connected) {
            socketRef.current.emit("live:image-update", {
                roomId: liveRoomIdRef.current,
                id,
                patch: { zIndex: nextZ },
            });
        }
    }, []);

    const handleUpdateImage = useCallback((id, patch) => {
        if (roomRoleRef.current === "Viewer") return;
        setImages((prev) =>
            prev.map((img) => (img.id === id ? { ...img, ...patch } : img))
        );
        if (liveRoomIdRef.current && socketRef.current?.connected) {
            socketRef.current.emit("live:image-update", {
                roomId: liveRoomIdRef.current,
                id,
                patch,
            });
        }
    }, []);

    const handleDeleteImage = useCallback(
        (id) => {
            if (roomRoleRef.current === "Viewer") return;
            setImages((prev) => {
                const nextImages = prev.filter((img) => img.id !== id);
                pushHistory(elementsRef.current, notesRef.current, nextImages);
                return nextImages;
            });
            setSelectedImageId((curr) => (curr === id ? null : curr));
            if (liveRoomIdRef.current && socketRef.current?.connected) {
                socketRef.current.emit("live:image-delete", {
                    roomId: liveRoomIdRef.current,
                    id,
                });
            }
        },
        [pushHistory]
    );

    const handleOpenImage = useCallback(
        async (file) => {
            if (roomRoleRef.current === "Viewer") {
                showToast("View-only mode: you cannot add images.", "error");
                return;
            }
            try {
                const { src, width, height } = await loadBoardImageFile(file);
                const board = boardRef.current;
                const boardW = board ? board.clientWidth : window.innerWidth;
                const boardH = board ? board.clientHeight : window.innerHeight;
                const x = Math.round(
                    Math.max(16, (boardW - width) / 2 - panOffsetRef.current.x)
                );
                const y = Math.round(
                    Math.max(16, (boardH - height) / 2 - panOffsetRef.current.y)
                );
                const maxZ = imagesRef.current.reduce(
                    (max, img) => Math.max(max, img.zIndex || 6),
                    6
                );
                const newImg = {
                    id: generateId("img"),
                    x,
                    y,
                    width,
                    height,
                    src,
                    name: file.name,
                    zIndex: maxZ + 1,
                };

                const nextImages = [...imagesRef.current, newImg];
                setImages(nextImages);
                setSelectedImageId(newImg.id);
                setSelectedNoteId(null);
                setSelectedElementId(null);
                setActiveTool("select");
                pushHistory(elementsRef.current, notesRef.current, nextImages);

                if (liveRoomIdRef.current && socketRef.current?.connected) {
                    socketRef.current.emit("live:image-add", {
                        roomId: liveRoomIdRef.current,
                        image: newImg,
                    });
                }
                showToast(`Added "${file.name}" to board`);
            } catch (err) {
                showToast(err.message || "Could not open image.", "error");
            }
        },
        [pushHistory, showToast]
    );

    const handleDeleteNote = useCallback(
        (id) => {
            if (roomRoleRef.current === "Viewer") return;
            setNotes((prev) => {
                const nextNotes = prev.filter((note) => note.id !== id);
                pushHistory(elementsRef.current, nextNotes);
                return nextNotes;
            });
            setSelectedNoteId((curr) => (curr === id ? null : curr));
            if (liveRoomIdRef.current && socketRef.current?.connected) {
                socketRef.current.emit("live:note-delete", {
                    roomId: liveRoomIdRef.current,
                    id,
                });
            }
        },
        [pushHistory]
    );

    const createStickyNoteAt = (x, y) => {
        const board = boardRef.current;
        const boardW = board ? board.clientWidth : window.innerWidth;
        const boardH = board ? board.clientHeight : window.innerHeight;
        const width = 220;
        const height = 190;

        const clampedX = Math.max(
            12,
            Math.min(x - width / 2, Math.max(12, boardW - width - 12))
        );
        const clampedY = Math.max(
            12,
            Math.min(y - height / 2, Math.max(12, boardH - height - 12))
        );

        const maxZ = notes.reduce((max, n) => Math.max(max, n.zIndex), 10);
        const newNote = {
            id: generateId("note"),
            x: clampedX,
            y: clampedY,
            width,
            height,
            text: "",
            color: "yellow",
            zIndex: maxZ + 1,
            autoFocus: true,
        };

        const nextNotes = [...notes, newNote];
        setNotes(nextNotes);
        setSelectedNoteId(newNote.id);
        pushHistory(elements, nextNotes);
        setActiveTool("select");

        if (liveRoomIdRef.current && socketRef.current?.connected) {
            socketRef.current.emit("live:note-add", {
                roomId: liveRoomIdRef.current,
                note: { ...newNote, autoFocus: false },
            });
        }
    };

    const commitTextElement = () => {
        const pos = textInputPosRef.current;
        if (!pos) return;
        const cleanText = textDraftRef.current.trim();
        textInputPosRef.current = null;
        textDraftRef.current = "";
        setTextInputPos(null);
        setTextDraft("");

        if (cleanText) {
            const newTextEl = {
                id: generateId("text"),
                type: "text",
                x: Math.round(pos.x),
                y: Math.round(pos.y),
                text: cleanText,
                fontSize: Math.max(18, strokeWidth * 6),
                color: strokeColor,
            };
            const nextElements = [...elementsRef.current, newTextEl];
            setElements(nextElements);
            pushHistory(nextElements, notesRef.current);

            if (liveRoomIdRef.current && socketRef.current?.connected) {
                socketRef.current.emit("live:element-add", {
                    roomId: liveRoomIdRef.current,
                    element: newTextEl,
                });
            }
        }
    };

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key !== "Delete" && e.key !== "Backspace") return;
            const tag = document.activeElement?.tagName;
            if (tag === "INPUT" || tag === "TEXTAREA") return;
            if (roomRoleRef.current === "Viewer") return;

            const targetId = selectedElementIdRef.current;
            if (!targetId) return;

            e.preventDefault();
            const nextElements = elementsRef.current.filter((el) => el.id !== targetId);
            setElements(nextElements);
            setSelectedElementId(null);
            pushHistory(nextElements, notesRef.current);

            if (liveRoomIdRef.current && socketRef.current?.connected) {
                socketRef.current.emit("live:elements-sync", {
                    roomId: liveRoomIdRef.current,
                    elements: nextElements,
                    notes: notesRef.current,
                });
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [pushHistory]);

    const startDrawing = (e) => {
        setSelectedNoteId(null);

        if (activeTool === "hand") {
            const { clientX, clientY } = getClientPoint(e);
            panStartRef.current = {
                clientX,
                clientY,
                originX: panOffsetRef.current.x,
                originY: panOffsetRef.current.y,
            };
            setIsPanning(true);
            return;
        }

        if (roomRoleRef.current === "Viewer") {
            showToast("View-only mode: you do not have edit permissions.", "error");
            return;
        }

        if (activeTool === "sticky") {
            const { x, y } = getCoordinates(e);
            createStickyNoteAt(x, y);
            return;
        }

        if (activeTool === "text") {
            e.preventDefault?.();
            const { x, y } = getCoordinates(e);
            if (textInputPosRef.current) {
                commitTextElement();
            }
            const nextPos = { x, y };
            textInputPosRef.current = nextPos;
            textDraftRef.current = "";
            setTextInputPos(nextPos);
            setTextDraft("");
            return;
        }

        if (activeTool === "select") {
            const { x, y } = getCoordinates(e);
            const hit = findElementAt(elements, x, y);
            setSelectedElementId(hit ? hit.id : null);
            if (hit) {
                draggingElementRef.current = {
                    id: hit.id,
                    baseElement: hit,
                    currentElement: hit,
                    startX: x,
                    startY: y,
                    moved: false,
                };
            }
            return;
        }

        setSelectedElementId(null);
        const { x, y } = getCoordinates(e);
        isDrawing.current = true;
        startPos.current = { x, y };

        if (activeTool === "pen" || activeTool === "brush" || activeTool === "eraser") {
            activeElementRef.current = {
                id: generateId(activeTool),
                type: activeTool,
                points: [{ x, y }],
                color: activeTool === "eraser" ? "#ffffff" : strokeColor,
                strokeWidth:
                    activeTool === "eraser"
                        ? brushSize * 2
                        : activeTool === "brush"
                          ? brushSize
                          : strokeWidth,
                strokeStyle: activeTool === "eraser" ? "solid" : strokeStyle,
            };
            redrawCanvas(canvasRef.current, elements, getPreviewList(), {
                panOffset: panOffsetRef.current,
                theme: themeRef.current,
            });
        }
    };

    const draw = (e) => {
        emitCursorPosition(e);

        if (panStartRef.current) {
            const { clientX, clientY } = getClientPoint(e);
            setPanOffset({
                x: Math.round(
                    panStartRef.current.originX + (clientX - panStartRef.current.clientX)
                ),
                y: Math.round(
                    panStartRef.current.originY + (clientY - panStartRef.current.clientY)
                ),
            });
            return;
        }

        // Moving an existing canvas object with Select tool
        if (draggingElementRef.current) {
            const drag = draggingElementRef.current;
            const { x, y } = getCoordinates(e);
            const dx = x - drag.startX;
            const dy = y - drag.startY;
            if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
                drag.moved = true;
            }
            const moved = translateElement(drag.baseElement, dx, dy);
            drag.currentElement = moved;
            const nextElements = upsertById(elementsRef.current, moved);
            setElements(nextElements);

            if (liveRoomIdRef.current && socketRef.current?.connected) {
                const now = Date.now();
                if (now - lastMoveEmitRef.current >= 25) {
                    lastMoveEmitRef.current = now;
                    socketRef.current.emit("live:element-move", {
                        roomId: liveRoomIdRef.current,
                        element: moved,
                    });
                }
            }
            return;
        }

        if (!isDrawing.current && activeTool === "select") {
            const { x, y } = getCoordinates(e);
            const hoverHit = Boolean(findElementAt(elementsRef.current, x, y));
            if (hoverHit !== isHoveringElement) {
                setIsHoveringElement(hoverHit);
            }
            return;
        }

        if (!isDrawing.current) return;
        const { x, y } = getCoordinates(e);

        if (activeTool === "pen" || activeTool === "brush" || activeTool === "eraser") {
            if (!activeElementRef.current) return;
            activeElementRef.current = {
                ...activeElementRef.current,
                points: [...activeElementRef.current.points, { x, y }],
            };
        } else if (
            activeTool === "rectangle" ||
            activeTool === "triangle" ||
            activeTool === "heart"
        ) {
            activeElementRef.current = {
                id: activeElementRef.current?.id || generateId(activeTool),
                type: activeTool,
                x: Math.round(Math.min(startPos.current.x, x)),
                y: Math.round(Math.min(startPos.current.y, y)),
                width: Math.round(Math.abs(x - startPos.current.x)),
                height: Math.round(Math.abs(y - startPos.current.y)),
                color: strokeColor,
                strokeWidth,
                strokeStyle,
            };
        } else if (activeTool === "circle") {
            const radius = Math.sqrt(
                Math.pow(x - startPos.current.x, 2) +
                    Math.pow(y - startPos.current.y, 2)
            );
            activeElementRef.current = {
                id: activeElementRef.current?.id || generateId("circle"),
                type: "circle",
                x: Math.round(startPos.current.x),
                y: Math.round(startPos.current.y),
                radius: Math.round(radius),
                color: strokeColor,
                strokeWidth,
                strokeStyle,
            };
        } else if (activeTool === "arrow" || activeTool === "line") {
            activeElementRef.current = {
                id: activeElementRef.current?.id || generateId(activeTool),
                type: activeTool,
                x: Math.round(startPos.current.x),
                y: Math.round(startPos.current.y),
                toX: Math.round(x),
                toY: Math.round(y),
                color: strokeColor,
                strokeWidth,
                strokeStyle,
            };
        }

        redrawCanvas(canvasRef.current, elements, getPreviewList(), {
            panOffset: panOffsetRef.current,
            theme: themeRef.current,
        });

        if (
            activeElementRef.current &&
            liveRoomIdRef.current &&
            socketRef.current?.connected
        ) {
            const now = Date.now();
            if (now - lastPreviewEmitRef.current >= 25) {
                lastPreviewEmitRef.current = now;
                socketRef.current.emit("live:draw-preview", {
                    roomId: liveRoomIdRef.current,
                    element: activeElementRef.current,
                });
            }
        }
    };

    const stopDrawing = () => {
        if (panStartRef.current) {
            panStartRef.current = null;
            setIsPanning(false);
            return;
        }

        if (draggingElementRef.current) {
            const drag = draggingElementRef.current;
            draggingElementRef.current = null;
            if (drag.moved) {
                const moved = drag.currentElement;
                const nextElements = upsertById(elementsRef.current, moved);
                setElements(nextElements);
                pushHistory(nextElements, notesRef.current);

                if (liveRoomIdRef.current && socketRef.current?.connected) {
                    socketRef.current.emit("live:element-move", {
                        roomId: liveRoomIdRef.current,
                        element: moved,
                    });
                }
            }
            return;
        }

        if (!isDrawing.current) return;
        isDrawing.current = false;

        const finalized = activeElementRef.current;
        activeElementRef.current = null;

        if (liveRoomIdRef.current && socketRef.current?.connected) {
            socketRef.current.emit("live:draw-preview-clear", {
                roomId: liveRoomIdRef.current,
            });
        }

        if (finalized) {
            const nextElements = [...elements, finalized];
            setElements(nextElements);
            pushHistory(nextElements, notes);

            if (liveRoomIdRef.current && socketRef.current?.connected) {
                socketRef.current.emit("live:element-add", {
                    roomId: liveRoomIdRef.current,
                    element: finalized,
                });
            }
        }
    };

    const syncFullStateToLive = (
        nextElements,
        nextNotes,
        nextImages = imagesRef.current
    ) => {
        if (liveRoomIdRef.current && socketRef.current?.connected) {
            socketRef.current.emit("live:elements-sync", {
                roomId: liveRoomIdRef.current,
                elements: nextElements,
                notes: nextNotes,
                images: nextImages,
            });
        }
    };

    const handleUndo = () => {
        if (roomRoleRef.current === "Viewer") return;
        if (historyStep > 0) {
            const newStep = historyStep - 1;
            const snap = history[newStep];
            const nextImgs = snap.images || [];
            setElements(snap.elements);
            setNotes(snap.notes);
            setImages(nextImgs);
            setHistoryStep(newStep);
            syncFullStateToLive(snap.elements, snap.notes, nextImgs);
        }
    };

    const handleRedo = () => {
        if (roomRoleRef.current === "Viewer") return;
        if (historyStep < history.length - 1) {
            const newStep = historyStep + 1;
            const snap = history[newStep];
            const nextImgs = snap.images || [];
            setElements(snap.elements);
            setNotes(snap.notes);
            setImages(nextImgs);
            setHistoryStep(newStep);
            syncFullStateToLive(snap.elements, snap.notes, nextImgs);
        }
    };

    const handleClearCanvas = () => {
        if (roomRoleRef.current === "Viewer") return;
        setElements([]);
        setNotes([]);
        setImages([]);
        setSelectedNoteId(null);
        setSelectedImageId(null);
        pushHistory([], [], []);
        syncFullStateToLive([], [], []);
    };

    const handleNewBoard = () => {
        setElements([]);
        setNotes([]);
        setImages([]);
        setSelectedNoteId(null);
        setSelectedImageId(null);
        setHistory([{ elements: [], notes: [], images: [] }]);
        setHistoryStep(0);
        setCurrentBoard({
            boardId: null,
            roomId: liveRoomId || "room01",
            title: "Untitled Board",
        });
        localStorage.removeItem(ACTIVE_BOARD_KEY);
        syncFullStateToLive([], [], []);
        showToast("Started a blank board");
    };

    const handleSaveDrawing = async ({ title, saveAsNew }) => {
        const cleanTitle = title.trim();
        if (!cleanTitle) {
            return { success: false, message: "Please enter a title for your drawing." };
        }

        const targetBoardId =
            saveAsNew || !currentBoard.boardId
                ? generateId("board")
                : currentBoard.boardId;

        const payload = {
            boardId: targetBoardId,
            roomId: liveRoomId || currentBoard.roomId || "room01",
            title: cleanTitle,
            elements: serializeBoardElements(elements, notes, images),
        };

        setIsSaving(true);
        try {
            const socket = socketRef.current;
            if (socket && socket.connected) {
                const res = await new Promise((resolve) => {
                    socket.emit("draft:save", payload, (ack) => resolve(ack));
                });
                if (res?.success && res.board) {
                    setCurrentBoard({
                        boardId: res.board.boardId,
                        roomId: res.board.roomId,
                        title: res.board.title,
                    });
                    localStorage.setItem(ACTIVE_BOARD_KEY, res.board.boardId);
                    showToast(`Saved "${res.board.title}"`);
                    return { success: true };
                }
            }

            const token = getToken();
            const response = await fetch(`${API_BASE_URL}/boards/save`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify(payload),
            });
            const result = await response.json();
            if (response.ok && result.success && result.board) {
                setCurrentBoard({
                    boardId: result.board.boardId,
                    roomId: result.board.roomId,
                    title: result.board.title,
                });
                localStorage.setItem(ACTIVE_BOARD_KEY, result.board.boardId);
                fetchDraftsHttp();
                showToast(`Saved "${result.board.title}"`);
                return { success: true };
            }
            return {
                success: false,
                message: result.message || "Failed to save drawing.",
            };
        } catch (err) {
            console.error("Save error:", err);
            return {
                success: false,
                message: "Unable to save right now. Check server connection.",
            };
        } finally {
            setIsSaving(false);
        }
    };

    const handleDeleteDraft = async (boardId) => {
        if (!boardId) return;
        const socket = socketRef.current;
        let deleted = false;

        if (socket && socket.connected) {
            const res = await new Promise((resolve) => {
                socket.emit("draft:delete", { boardId }, (ack) => resolve(ack));
            });
            deleted = Boolean(res?.success);
        }

        if (!deleted) {
            const token = getToken();
            try {
                const response = await fetch(
                    `${API_BASE_URL}/boards/${encodeURIComponent(boardId)}`,
                    {
                        method: "DELETE",
                        headers: { Authorization: `Bearer ${token}` },
                    }
                );
                deleted = response.ok;
                if (deleted) fetchDraftsHttp();
            } catch (err) {
                console.error("Delete draft error:", err);
            }
        }

        if (deleted) {
            if (currentBoard.boardId === boardId) {
                setCurrentBoard((prev) => ({ ...prev, boardId: null }));
                localStorage.removeItem(ACTIVE_BOARD_KEY);
            }
            showToast("Draft deleted");
        } else {
            showToast("Failed to delete draft", "error");
        }
    };

    const handleRefreshDrafts = () => {
        const socket = socketRef.current;
        if (socket && socket.connected) {
            socket.emit("drafts:list", (res) => {
                if (res?.success && Array.isArray(res.drafts)) {
                    setDrafts(res.drafts);
                }
            });
        } else {
            fetchDraftsHttp(true);
        }
    };

    const cursorList = Object.values(remoteCursors);

    return (
        <div
            className={`home ${isPanning ? "panning" : ""} ${
                isHoveringElement ? "hovering-object" : ""
            }`}
            data-tool={activeTool}
            data-theme={theme}
        >
            <Navbar
                activeTool={activeTool}
                strokeColor={strokeColor}
                setStrokeColor={setStrokeColor}
                brushSize={brushSize}
                setBrushSize={setBrushSize}
                strokeWidth={strokeWidth}
                setStrokeWidth={setStrokeWidth}
                strokeStyle={strokeStyle}
                setStrokeStyle={setStrokeStyle}
                onClearCanvas={handleClearCanvas}
                onLogout={onLogout}
                currentBoard={currentBoard}
                drafts={drafts}
                isSaving={isSaving}
                isDraftsLoading={isDraftsLoading}
                onSaveDrawing={handleSaveDrawing}
                onLoadDraft={handleLoadDraft}
                onDeleteDraft={handleDeleteDraft}
                onRefreshDrafts={handleRefreshDrafts}
                onNewBoard={handleNewBoard}
                onOpenImage={handleOpenImage}
                theme={theme}
                setTheme={setTheme}
            />

            <section
                className="drawingArea"
                ref={boardRef}
                onMouseMove={emitCursorPosition}
            >
                <canvas
                    ref={canvasRef}
                    onMouseDown={(e) => {
                        setSelectedImageId(null);
                        startDrawing(e);
                    }}
                    onMouseMove={draw}
                    onMouseUp={stopDrawing}
                    onMouseLeave={stopDrawing}
                    onTouchStart={(e) => {
                        setSelectedImageId(null);
                        startDrawing(e);
                    }}
                    onTouchMove={draw}
                    onTouchEnd={stopDrawing}
                ></canvas>

                {images.map((imgItem) => (
                    <BoardImage
                        key={imgItem.id}
                        item={imgItem}
                        isSelected={selectedImageId === imgItem.id}
                        boardRef={boardRef}
                        panOffset={panOffset}
                        readOnly={roomRole === "Viewer"}
                        onSelect={handleSelectImage}
                        onUpdate={handleUpdateImage}
                        onDelete={handleDeleteImage}
                    />
                ))}

                {notes.map((note) => (
                    <StickyNote
                        key={note.id}
                        note={note}
                        isSelected={selectedNoteId === note.id}
                        boardRef={boardRef}
                        panOffset={panOffset}
                        onSelect={handleSelectNote}
                        onUpdate={handleUpdateNote}
                        onDelete={handleDeleteNote}
                    />
                ))}

                {textInputPos && (
                    <input
                        ref={textInputRef}
                        type="text"
                        className="canvas-text-input"
                        style={{
                            left: `${textInputPos.x + panOffset.x}px`,
                            top: `${textInputPos.y + panOffset.y}px`,
                            color:
                                theme === "dark" &&
                                strokeColor.toLowerCase() === "#000000"
                                    ? "#f8fafc"
                                    : strokeColor,
                            fontSize: `${Math.max(18, strokeWidth * 6)}px`,
                        }}
                        placeholder="Type text & press Enter..."
                        value={textDraft}
                        onChange={(e) => {
                            textDraftRef.current = e.target.value;
                            setTextDraft(e.target.value);
                        }}
                        onBlur={commitTextElement}
                        onKeyDown={(e) => {
                            if (e.key === "Enter") {
                                e.preventDefault();
                                commitTextElement();
                            } else if (e.key === "Escape") {
                                textInputPosRef.current = null;
                                textDraftRef.current = "";
                                setTextInputPos(null);
                                setTextDraft("");
                            }
                        }}
                    />
                )}

                {/* Remote user live cursors */}
                {cursorList.map((cursor) => (
                    <div
                        key={cursor.socketId}
                        className="remote-cursor"
                        style={{
                            transform: `translate3d(${cursor.x + panOffset.x}px, ${
                                cursor.y + panOffset.y
                            }px, 0)`,
                        }}
                    >
                        <svg
                            width="18"
                            height="18"
                            viewBox="0 0 24 24"
                            fill="none"
                            xmlns="http://www.w3.org/2000/svg"
                        >
                            <path
                                d="M4 3L20 11L12.5 13.5L9.5 21L4 3Z"
                                fill={cursor.color || "#3b82f6"}
                                stroke="#ffffff"
                                strokeWidth="2"
                                strokeLinejoin="round"
                            />
                        </svg>
                        <div
                            className="remote-cursor-label"
                            style={{ backgroundColor: cursor.color || "#3b82f6" }}
                        >
                            {cursor.username}
                        </div>
                    </div>
                ))}
            </section>

            {roomRole === "Viewer" && liveRoomId && (
                <div className="viewer-mode-banner">
                    <i className="fa-regular fa-eye"></i>
                    <span>View-only mode — you can watch live updates</span>
                </div>
            )}

            {activeTool === "sticky" && (
                <div className="sticky-place-hint">
                    <i className="fa-regular fa-note-sticky"></i>
                    <span>Click anywhere on the board to place a sticky note</span>
                </div>
            )}

            {activeTool === "text" && (
                <div className="sticky-place-hint">
                    <i className="fa-solid fa-font"></i>
                    <span>Click anywhere on the board to add text</span>
                </div>
            )}

            <div className="toolbar">
                <ul className="options">
                    <li className="option">
                        <button
                            className={activeTool === "pen" ? "active" : ""}
                            onClick={() => setActiveTool("pen")}
                            title="Pen"
                        >
                            <i className="fa-solid fa-pencil"></i>
                        </button>
                    </li>

                    <li className="option">
                        <button
                            className={activeTool === "brush" ? "active" : ""}
                            onClick={() => setActiveTool("brush")}
                            title="Brush"
                        >
                            <i className="fa-solid fa-paintbrush"></i>
                        </button>
                    </li>

                    <li className="option">
                        <button
                            className={activeTool === "select" ? "active" : ""}
                            onClick={() => setActiveTool("select")}
                            title="Select / Move"
                        >
                            <i className="fa-solid fa-arrow-pointer"></i>
                        </button>
                    </li>

                    <li className="option">
                        <button
                            className={activeTool === "line" ? "active" : ""}
                            onClick={() => setActiveTool("line")}
                            title="Straight Line"
                        >
                            <i
                                className="fa-solid fa-minus"
                                style={{ transform: "rotate(-35deg)" }}
                            ></i>
                        </button>
                    </li>

                    <li className="option">
                        <button
                            className={activeTool === "rectangle" ? "active" : ""}
                            onClick={() => setActiveTool("rectangle")}
                            title="Rectangle"
                        >
                            <i className="fa-regular fa-square"></i>
                        </button>
                    </li>

                    <li className="option">
                        <button
                            className={activeTool === "triangle" ? "active" : ""}
                            onClick={() => setActiveTool("triangle")}
                            title="Triangle"
                        >
                            <svg
                                width="15"
                                height="15"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.1"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                            >
                                <polygon points="12 4 21 20 3 20" />
                            </svg>
                        </button>
                    </li>

                    <li className="option">
                        <button
                            className={activeTool === "circle" ? "active" : ""}
                            onClick={() => setActiveTool("circle")}
                            title="Circle"
                        >
                            <i className="fa-regular fa-circle"></i>
                        </button>
                    </li>

                    <li className="option">
                        <button
                            className={activeTool === "heart" ? "active" : ""}
                            onClick={() => setActiveTool("heart")}
                            title="Heart"
                        >
                            <i className="fa-regular fa-heart"></i>
                        </button>
                    </li>

                    <li className="option">
                        <button
                            className={activeTool === "arrow" ? "active" : ""}
                            onClick={() => setActiveTool("arrow")}
                            title="Arrow"
                        >
                            <i className="fa-solid fa-arrow-right-long"></i>
                        </button>
                    </li>

                    <li className="option">
                        <button
                            className={activeTool === "text" ? "active" : ""}
                            onClick={() => setActiveTool("text")}
                            title="Text"
                        >
                            <i className="fa-solid fa-font"></i>
                        </button>
                    </li>

                    <li className="option">
                        <button
                            className={activeTool === "hand" ? "active" : ""}
                            onClick={() => setActiveTool("hand")}
                            onDoubleClick={() => setPanOffset({ x: 0, y: 0 })}
                            title="Hand (Drag to pan, double-click to reset)"
                        >
                            <i className="fa-solid fa-hand"></i>
                        </button>
                    </li>

                    <li className="option">
                        <button
                            className={activeTool === "eraser" ? "active" : ""}
                            onClick={() => setActiveTool("eraser")}
                            title="Eraser"
                        >
                            <i className="fa-solid fa-eraser"></i>
                        </button>
                    </li>

                    <li className="option">
                        <button
                            className={activeTool === "sticky" ? "active" : ""}
                            onClick={() => setActiveTool("sticky")}
                            title="Sticky Note"
                        >
                            <i className="fa-regular fa-note-sticky"></i>
                        </button>
                    </li>

                    <li className="option">
                        <button onClick={handleClearCanvas} title="Clear Canvas">
                            <i
                                className="fa-solid fa-trash-can"
                                style={{ color: "rgb(209, 21, 21)" }}
                            ></i>
                        </button>
                    </li>
                </ul>
            </div>

            {/* Live Sessions Button & Connected Participants */}
            <div className="live-controls-bar">
                {liveRoomId && participants.length > 0 && (
                    <button
                        type="button"
                        className="live-participants-pill"
                        onClick={() => setLiveModalOpen(true)}
                        title="Connected Participants"
                    >
                        <div className="live-avatar-stack">
                            {participants.slice(0, 4).map((p) => (
                                <span
                                    key={p.socketId}
                                    className="live-stack-avatar"
                                    style={{ backgroundColor: p.color || "#3b82f6" }}
                                    title={p.username}
                                >
                                    {(p.username || "U").charAt(0).toUpperCase()}
                                </span>
                            ))}
                        </div>
                        <span className="live-stack-label">
                            {participants.length} live
                        </span>
                    </button>
                )}

                <button
                    type="button"
                    className={`live-session-btn ${liveRoomId ? "active" : ""}`}
                    onClick={() => setLiveModalOpen(true)}
                >
                    <i className="fa-solid fa-video"></i>
                    <span>{liveRoomId ? `Live: ${liveRoomId}` : "Live Sessions"}</span>
                </button>
            </div>

            <LiveSessionModal
                isOpen={liveModalOpen}
                onClose={() => setLiveModalOpen(false)}
                liveRoomId={liveRoomId}
                roomDetails={roomDetails}
                roomRole={roomRole}
                participants={participants}
                mySocketId={mySocketId}
                onStartLive={handleStartLive}
                onJoinLive={joinLiveRoom}
                onLeaveLive={handleLeaveLive}
                onRoomUpdated={setRoomDetails}
            />

            {(panOffset.x !== 0 || panOffset.y !== 0) && (
                <button
                    type="button"
                    className="reset-pan-btn"
                    onClick={() => setPanOffset({ x: 0, y: 0 })}
                    title="Reset board pan to center"
                >
                    <i className="fa-solid fa-crosshairs"></i>
                    <span>Reset View</span>
                </button>
            )}

            <div className="history-tools">
                <button
                    className="tool-btn"
                    onClick={handleUndo}
                    disabled={historyStep <= 0}
                    style={{ opacity: historyStep <= 0 ? 0.4 : 1 }}
                    title="Undo"
                >
                    <i className="fa-solid fa-rotate-left"></i>
                </button>

                <button
                    className="tool-btn"
                    onClick={handleRedo}
                    disabled={historyStep >= history.length - 1}
                    style={{ opacity: historyStep >= history.length - 1 ? 0.4 : 1 }}
                    title="Redo"
                >
                    <i className="fa-solid fa-rotate-right"></i>
                </button>
            </div>

            {toast && (
                <div className={`board-toast ${toast.type}`} role="status">
                    <i
                        className={`fa-solid ${
                            toast.type === "error"
                                ? "fa-circle-exclamation"
                                : "fa-circle-check"
                        }`}
                    ></i>
                    <span>{toast.message}</span>
                </div>
            )}
        </div>
    );
}

export default Home;
