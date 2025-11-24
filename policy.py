# policy.py (versión con detección de forks y depth-4 selective)
# -------------------------------------------------------------
# Esta versión implementa una política avanzada para Conecta 4
# con:
#   ✔ detección de victorias inmediatas
#   ✔ bloqueos obligatorios
#   ✔ detección de forks del oponente (amenazas dobles)
#   ✔ creación de forks propios
#   ✔ análisis selectivo profundidad-4 para movimientos seguros
#   ✔ heurísticas posicionales
#   ✔ ranking de movimientos riesgosos
#   ✔ modo debug para inspección completa
#
# El objetivo es maximizar defensivamente estabilidad sin caer en trampas
# de doble-amenaza del oponente, mientras busca oportunidades forzadas.

import numpy as np

# El autograder del proyecto usa esta clase Policy; si no está disponible,
# definimos una mínima para trabajar localmente.
try:
    from connect4.policy import Policy
except ImportError:
    class Policy:
        def mount(self): pass
        def act(self, s): raise NotImplementedError

# Dimensiones estándar de Conecta 4
ROWS = 6
COLS = 7

# Si se pone True, imprimirá diagnóstico detallado en cada turno
DEBUG = False

# ============================================================
#   HELPERS DE JUEGO: MANEJO DE TABLERO Y MOVIMIENTOS
# ============================================================

def get_winner(board):
    """
    Determina si existe un ganador en el tablero.
    Revisa horizontales, verticales, diagonales / y \
    Retorna:
        1  -> ganó amarillo
       -1  -> ganó rojo
        0  -> nadie ha ganado aún
    """
    for r in range(ROWS):
        for c in range(COLS):
            p = board[r, c]
            if p == 0:
                continue
            # Horizontal
            if c + 3 < COLS and all(board[r, c+i] == p for i in range(4)):
                return int(p)
            # Vertical
            if r + 3 < ROWS and all(board[r+i, c] == p for i in range(4)):
                return int(p)
            # Diagonal ↘
            if r + 3 < ROWS and c + 3 < COLS and all(board[r+i, c+i] == p for i in range(4)):
                return int(p)
            # Diagonal ↙
            if r + 3 < ROWS and c - 3 >= 0 and all(board[r+i, c-i] == p for i in range(4)):
                return int(p)
    return 0


def is_col_free(board, col):
    """Devuelve True si la columna tiene al menos una celda libre arriba."""
    return board[0, col] == 0


def get_valid_moves(board):
    """Lista de columnas donde se puede jugar."""
    return [c for c in range(COLS) if is_col_free(board, c)]


def apply_move(board, col, player):
    """
    Simula dejar caer una ficha en la columna col para 'player'.
    Devuelve una copia del tablero actualizado.
    """
    nb = board.copy()
    for r in range(ROWS - 1, -1, -1):  # buscar desde abajo
        if nb[r, col] == 0:
            nb[r, col] = player
            return nb
    raise ValueError("invalid move")


def current_player_from_board(board):
    """
    Determina quién debe jugar ahora basándose en el número de fichas.
    -1 = rojo, 1 = amarillo.
    """
    reds = int((board == -1).sum())
    yellows = int((board == 1).sum())
    # Si ambos tienen igual número de fichas, es turno del rojo (-1)
    return -1 if reds == yellows else 1


# ============================================================
#   DETECCIÓN DE AMENAZAS (victorias inmediatas, dobles, etc.)
# ============================================================

# Orden que favorece columnas centrales al desempatar
CENTER_ORDER = sorted(range(COLS), key=lambda c: abs(c - (COLS-1)/2))

def immediate_winning_moves(board, player):
    """Columnas donde una jugada inmediata ocasiona victoria para 'player'."""
    wins = []
    for mv in get_valid_moves(board):
        nb = apply_move(board, mv, player)
        if get_winner(nb) == player:
            wins.append(mv)
    return wins


def count_immediate_wins(board, player):
    """Número de jugadas ganadoras inmediatas para 'player'."""
    return len(immediate_winning_moves(board, player))


def creates_double_threat(board, mv, player):
    """
    Devuelve True si al jugar mv, el jugador crea ≥2 victorias inmediatas en su turno.
    Eso es un fork propio (doble amenaza).
    """
    nb = apply_move(board, mv, player)
    return count_immediate_wins(nb, player) >= 2


def gives_opponent_double(board, mv, player):
    """
    Devuelve True si al jugar mv, el oponente quedaría con ≥2 victorias inmediatas.
    Es absolutamente malo.
    """
    opp = -player
    nb = apply_move(board, mv, player)
    return count_immediate_wins(nb, opp) >= 2


def gives_opponent_any_immediate(board, mv, player):
    """
    Devuelve True si la jugada mv hace que el oponente gane de inmediato en su turno.
    """
    opp = -player
    nb = apply_move(board, mv, player)
    return len(immediate_winning_moves(nb, opp)) > 0


def get_required_blocks(board, player):
    """
    Columnas donde el oponente ganaría si NO bloqueamos ahora.
    Es un conjunto (set) de bloqueos obligatorios.
    """
    opp = -player
    return set(immediate_winning_moves(board, opp))


# ============================================================
#   DETECCIÓN DE FORKS DEL OPONENTE
# ============================================================

def opponent_fork_columns(board, opp):
    """
    Devuelve columnas donde el oponente, si juega AHORA,
    crea un fork (≥2 victorias inmediatas para el próximo turno).
    """
    forks = set()
    for c in range(COLS):
        if not is_col_free(board, c):
            continue
        nb = apply_move(board, c, opp)
        if count_immediate_wins(nb, opp) >= 2:
            forks.add(c)
    return forks


def can_force_response_with_my_double(board, player):
    """
    Verifica si el jugador puede hacer un movimiento que OBLIGUE al oponente a responder,
    típicamente mediante:
        - victoria inmediata
        - doble amenaza propia
    Retorna:
        (mv, tipo) con tipo = 'win' o 'double'
        None si no existe.
    """
    valid = get_valid_moves(board)
    for mv in valid:
        nb = apply_move(board, mv, player)
        # si gana, es forzado
        if get_winner(nb) == player:
            return mv, 'win'
        # si crea fork propio, también fuerza una respuesta
        if count_immediate_wins(nb, player) >= 2:
            return mv, 'double'
    return None


# ============================================================
#   HEURÍSTICA DE RANKING DE MOVIMIENTOS
# ============================================================

def move_priority(board, player, mv, required_blocks=None):
    """
    Devuelve un score heurístico para priorizar movimientos.
    No aplica bonus si el movimiento es inseguro.
    """
    if required_blocks is None:
        required_blocks = []

    nb = apply_move(board, mv, player)
    opp = -player

    # 1) victoria inmediata
    if get_winner(nb) == player:
        return 100000

    # 2) bloquear victoria inmediata
    if mv in required_blocks:
        return 90000

    # 3) movimientos catastróficos: dar victoria al oponente
    if gives_opponent_any_immediate(board, mv, player):
        return -1000000

    # 4) dar fork al oponente
    if gives_opponent_double(board, mv, player):
        return -900000

    # -------------------------------------------------------------------
    #           Heurística posicional para movimientos "seguros"
    # -------------------------------------------------------------------
    score = 0

    # A) si creo doble amenaza -> excelente
    if creates_double_threat(board, mv, player):
        score += 8000

    # B) preferencia por el centro (las columnas centrales son más fuertes)
    center = (COLS - 1) / 2
    score += 10 - abs(mv - center)

    # C) jugadas más bajas (más soporte estructural)
    height = ROWS - 1
    for r in range(ROWS):
        if board[r, mv] != 0:
            height = r - 1
            break
    score += (ROWS - 1 - height) * 0.5

    # D) penalizar si permite amenazas del rival tras mover
    score -= count_immediate_wins(nb, opp) * 50

    return score


# ============================================================
#   ANÁLISIS PROFUNDIDAD 4 SELECTIVO (defensa avanzada)
# ============================================================

def is_safe_depth4_selective(board, mv, player):
    """
    Analiza secuencia player -> opp -> player -> opp,
    pero solo explora ramas peligrosas donde el oponente puede generar forks.
    Devuelve False si el movimiento es inseguro.
    """
    nb = apply_move(board, mv, player)
    opp = -player

    # Si el oponente gana inmediatamente tras tu movimiento -> prohibido
    if len(immediate_winning_moves(nb, opp)) > 0:
        return False

    # Revisar TODAS las respuestas razonables del oponente
    for opp_mv in get_valid_moves(nb):
        nb2 = apply_move(nb, opp_mv, opp)

        # Si el oponente gana con esa respuesta -> movimiento inseguro
        if get_winner(nb2) == opp:
            return False

        # Si ya creó un fork -> ver si tú puedes defender
        if count_immediate_wins(nb2, opp) >= 2:
            can_reply = False
            for my_mv in get_valid_moves(nb2):
                nb3 = apply_move(nb2, my_mv, player)
                if get_winner(nb3) == player:
                    can_reply = True
                    break
                if count_immediate_wins(nb3, opp) == 0 and len(immediate_winning_moves(nb3, opp)) == 0:
                    can_reply = True
                    break
            if not can_reply:
                return False

        # Comprobación adicional: oponente podría crear un fork EN SU SIGUIENTE turno
        opp_future_forks = opponent_fork_columns(nb2, opp)
        if opp_future_forks:
            can_reply = False
            for my_mv in get_valid_moves(nb2):
                nb3 = apply_move(nb2, my_mv, player)
                if not opponent_fork_columns(nb3, opp):
                    can_reply = True
                    break
            if not can_reply:
                return False

    return True


def worst_opponent_wins_after_response(board, mv, player):
    """
    Para ordenar movimientos riesgoso cuando no hay opciones totalmente seguras.
    Devuelve:
        has_instant_loss (bool)   -> si el oponente puede ganar directamente tras mv
        max_wins_after (int)      -> peor número de amenazas inmediatas del oponente
    """
    nb = apply_move(board, mv, player)
    opp = -player
    max_wins = 0

    for opp_mv in get_valid_moves(nb):
        nb2 = apply_move(nb, opp_mv, opp)
        if get_winner(nb2) == opp:
            return True, 999
        max_wins = max(max_wins, count_immediate_wins(nb2, opp))

    return False, max_wins


# ============================================================
#   DEBUGGING (solo si DEBUG=True)
# ============================================================

def debug_print_evals(board, player):
    """Imprime diagnósticos detallados por movimiento."""
    if not DEBUG:
        return
    
    valid = get_valid_moves(board)
    opp = -player

    print("\n" + "="*60)
    print("DEBUG EVALS")
    print("="*60)
    print(f"required_blocks: {sorted(list(get_required_blocks(board, player)))}")
    print(f"opp_potential_forks: {sorted(list(opponent_fork_columns(board, opp)))}")
    print("\nPor movimiento:")

    for mv in valid:
        nb = apply_move(board, mv, player)
        priority = move_priority(board, player, mv, get_required_blocks(board, player))
        print(f"  Col {mv}:")
        print(f"    move_priority={priority}")
        print(f"    gives_opp_double={gives_opponent_double(board, mv, player)}")
        print(f"    gives_opp_immediate={gives_opponent_any_immediate(board, mv, player)}")
        print(f"    creates_double={creates_double_threat(board, mv, player)}")
        print(f"    is_safe_depth4={is_safe_depth4_selective(board, mv, player)}")

    print("="*60 + "\n")


# ============================================================
#   POLÍTICA PRINCIPAL VictorIA
# ============================================================

class VictorIA(Policy):
    def __init__(self):
        pass

    def mount(self, timeout=None):
        """
        El autograder envía un parámetro timeout.
        No lo usamos, pero debemos aceptarlo.
        """
        self.timeout = timeout
        return None

    def act(self, s: np.ndarray) -> int:
        """
        Dado el estado del tablero, devuelve la columna óptima.
        """
        board = s.copy()

        # Si el juego está terminado o no hay movimientos válidos, jugar algo válido.
        if get_winner(board) != 0 or not any(board[0] == 0):
            valid = get_valid_moves(board)
            return int(valid[0]) if valid else 0

        # Determinar jugador actual
        player = current_player_from_board(board)
        opp = -player
        valid_moves = get_valid_moves(board)

        # Mostrar evaluaciones si DEBUG=True
        debug_print_evals(board, player)

        # Columnas que bloquean victoria inmediata del oponente
        required_blocks = get_required_blocks(board, player)

        # ====================================================
        # 1. VICTORIA INMEDIATA
        # ====================================================
        for mv in valid_moves:
            nb = apply_move(board, mv, player)
            if get_winner(nb) == player:
                return int(mv)

        # ====================================================
        # 2. BLOQUEO DE FORKS DEL OPONENTE
        # ====================================================
        opp_potential_forks = opponent_fork_columns(board, opp)

        if opp_potential_forks:
            # (A) Bloqueo directo del fork si es posible
            valid_fork_blocks = [c for c in valid_moves if c in opp_potential_forks]
            if valid_fork_blocks:
                # Preferir el bloqueo más central
                valid_fork_blocks.sort(key=lambda c: abs(c - (COLS-1)/2))
                return int(valid_fork_blocks[0])

            # (B) Si no puedo bloquear, intentar FORZAR respuesta con una doble propia
            forcing = can_force_response_with_my_double(board, player)
            if forcing is not None:
                mv_force, typ = forcing
                return int(mv_force)

            # (C) Minimizar forks futuros: elegir el movimiento que reduzca la capacidad del oponente
            worst_scores = []
            for mv in valid_moves:
                nb = apply_move(board, mv, player)
                max_future_forks = 0
                for opp_mv in get_valid_moves(nb):
                    nb2 = apply_move(nb, opp_mv, opp)
                    max_future_forks = max(max_future_forks,
                                           len(opponent_fork_columns(nb2, opp)))
                worst_scores.append((max_future_forks, abs(mv - (COLS-1)/2), mv))

            worst_scores.sort(key=lambda t: (t[0], t[1]))
            return int(worst_scores[0][2])

        # ====================================================
        # 3. BLOQUEOS REQUERIDOS (victoria inmediata del rival)
        # ====================================================
        if required_blocks:
            possible = [mv for mv in valid_moves if mv in required_blocks]
            if possible:
                # A) Priorizar bloqueos seguros que no den victoria al oponente
                safe_blocks = []
                for mv in possible:
                    nb = apply_move(board, mv, player)
                    if len(immediate_winning_moves(nb, opp)) == 0 and count_immediate_wins(nb, opp) == 0:
                        safe_blocks.append(mv)

                if safe_blocks:
                    safe_blocks.sort(key=lambda m: abs(m - (COLS-1)/2))
                    return int(safe_blocks[0])

                # B) Si no hay bloqueos perfectos, tomar el menos malo
                possible.sort(key=lambda m: (
                    count_immediate_wins(apply_move(board, m, player), opp),
                    abs(m - (COLS-1)/2)
                ))
                return int(possible[0])

        # ====================================================
        # 4. FILTRAR JUGADAS PELIGROSAS (dan victoria o doble al rival)
        # ====================================================
        safe = []
        for mv in valid_moves:
            nb = apply_move(board, mv, player)
            if gives_opponent_any_immediate(board, mv, player):  # da victoria inmediata
                continue
            if gives_opponent_double(board, mv, player):         # da fork
                continue
            safe.append(mv)

        # ====================================================
        # 5. ANÁLISIS DEPTH-4 ENTRE LOS "SAFE"
        # ====================================================
        candidates = safe if safe else valid_moves
        depth4_safe = [mv for mv in candidates if is_safe_depth4_selective(board, mv, player)]

        if depth4_safe:
            # A) preferir los que crean forks propios
            my_doubles = [mv for mv in depth4_safe if creates_double_threat(board, mv, player)]
            if my_doubles:
                my_doubles.sort(key=lambda m: -move_priority(board, player, m, required_blocks))
                return int(my_doubles[0])

            # B) si no hay forks propios, ordenar por move_priority
            depth4_safe.sort(key=lambda m: -move_priority(board, player, m, required_blocks))
            return int(depth4_safe[0])

        # ====================================================
        # 6. SI NO HAY depth4_safe PERO SÍ safe -> elegir el menos riesgoso
        # ====================================================
        if safe:
            ranked = []
            for mv in safe:
                instant_loss, max_wins = worst_opponent_wins_after_response(board, mv, player)
                ranked.append((instant_loss, max_wins, abs(mv - (COLS-1)/2), mv))
            ranked.sort(key=lambda t: (t[0], t[1], t[2]))
            return int(ranked[0][3])

        # ====================================================
        # 7. ÚLTIMO RECURSO: usar move_priority incluso si no son seguros
        # ====================================================
        scored_all = []
        for mv in valid_moves:
            priority = move_priority(board, player, mv, required_blocks)
            scored_all.append((-priority, abs(mv - (COLS-1)/2), mv))

        scored_all.sort()
        return int(scored_all[0][2])
