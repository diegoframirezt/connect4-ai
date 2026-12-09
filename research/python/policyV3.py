# policy.py (versión mejorada: bloqueo seguro profundidad-2 + chequeo selectivo profundidad-3)
import math
import numpy as np

# Intentamos importar la clase base Policy.
# Si no existe (por ejemplo, al ejecutar localmente), definimos un stub mínimo.
try:
    from connect4.policy import Policy
except ImportError:
    class Policy:
        def mount(self): pass
        def act(self, s): raise NotImplementedError

# Parámetros globales del MCTS
SIMULATIONS = 500            # número de simulaciones MCTS
EXPLORATION_C = 1.414        # constante de exploración UCB
RANDOM_SEED = 911            # semilla para RNG reproducible

# Tamaño del tablero estándar de Conecta-4
ROWS = 6
COLS = 7

# --------------------------------------------
# Helpers (funciones utilitarias generales)
# --------------------------------------------

def get_winner(board):
    """
    Determina si hay un ganador en el tablero.
    Revisa:
        - horizontales
        - verticales
        - diagonales /
        - diagonales \
    Retorna:
        1  -> gana amarillo
        -1 -> gana rojo
        0  -> nadie ha ganado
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

            # Diagonal principal \
            if r + 3 < ROWS and c + 3 < COLS and all(board[r+i, c+i] == p for i in range(4)):
                return int(p)

            # Diagonal secundaria /
            if r + 3 < ROWS and c - 3 >= 0 and all(board[r+i, c-i] == p for i in range(4)):
                return int(p)

    return 0


def is_col_free(board, col):
    """Una columna está libre si su celda superior es 0 (vacía)."""
    return board[0, col] == 0


def get_valid_moves(board):
    """Lista de columnas donde todavía se puede jugar."""
    return [c for c in range(COLS) if is_col_free(board, c)]


def apply_move(board, col, player):
    """
    Inserta una ficha 'player' (-1 o 1) en la columna dada.
    Copia el tablero para no mutar el original.
    """
    nb = board.copy()
    for r in range(ROWS - 1, -1, -1):
        if nb[r, col] == 0:
            nb[r, col] = player
            return nb
    raise ValueError("invalid move")


def current_player_from_board(board):
    """
    Determina quién juega ahora:
        -1 si hay igual número de fichas (le toca a rojo)
         1 si hay más rojas que amarillas (le toca a amarillo)
    """
    reds = int((board == -1).sum())
    yellows = int((board == 1).sum())
    return -1 if reds == yellows else 1


# --------------------------------------------
# Threat detection (detección de amenazas)
# --------------------------------------------

# Orden preferido de columnas: centro > adyacentes > extremos.
CENTER_ORDER = sorted(range(COLS), key=lambda c: abs(c - (COLS-1)/2))


def immediate_winning_moves(board, player):
    """
    Retorna todos los movimientos que hacen ganar de inmediato al jugador.
    """
    wins = []
    for mv in get_valid_moves(board):
        nb = apply_move(board, mv, player)
        if get_winner(nb) == player:
            wins.append(mv)
    return wins


def count_immediate_wins(board, player):
    """Cuenta cuántos movimientos ganan de inmediato."""
    return len(immediate_winning_moves(board, player))


def creates_double_threat(board, mv, player):
    """
    Evalúa si jugar 'mv' crea 2 formas distintas de ganar en el siguiente turno
    (doble amenaza).
    """
    nb = apply_move(board, mv, player)
    return count_immediate_wins(nb, player) >= 2


def gives_opponent_double(board, mv, player):
    """
    Evalúa si jugar 'mv' permite que el oponente tenga una doble amenaza.
    """
    opp = -player
    nb = apply_move(board, mv, player)
    return count_immediate_wins(nb, opp) >= 2


def gives_opponent_any_immediate(board, mv, player):
    """
    Evalúa si jugar 'mv' deja un movimiento ganador inmediato para el oponente.
    """
    opp = -player
    nb = apply_move(board, mv, player)
    return len(immediate_winning_moves(nb, opp)) > 0


def move_priority(board, player, mv):
    """
    Genera un puntaje heurístico para ordenar movimientos:
        +1000 si gana de inmediato
        +90   si bloquea victoria inmediata del oponente
        +70   si crea doble propia
        -200  si regala doble del oponente
        -150  si regala victoria inmediata
        + (cercanía al centro)
    """
    score = 0
    nb = apply_move(board, mv, player)

    # Jugada ganadora → prioridad máxima
    if get_winner(nb) == player:
        return 1000

    opp = -player

    # Bloqueo inmediato del oponente
    if mv in immediate_winning_moves(board, opp):
        score += 90

    # Doble amenaza propia
    if creates_double_threat(board, mv, player):
        score += 70

    # Regala doble del oponente
    if gives_opponent_double(board, mv, player):
        score -= 200

    # Regala victoria inmediata
    if gives_opponent_any_immediate(board, mv, player):
        score -= 150

    # Bonificación por cercanía al centro
    center = (COLS - 1) / 2
    score += 10 - abs(mv - center)

    return score


# --------------------------------------------
# Depth-3 selective utilities (nuevo)
# --------------------------------------------

def is_safe_depth3(board, mv, player):
    """
    Evalúa si un movimiento es SEGURO a profundidad 3:
        player juega mv
        luego para *cada* respuesta del oponente:
            - si el oponente gana inmediatamente → inseguro
            - si el oponente crea doble amenaza → inseguro

    Si ninguna respuesta del oponente es fatal, entonces mv es "depth3-safe".
    """
    nb = apply_move(board, mv, player)
    opp = -player

    for opp_mv in get_valid_moves(nb):
        nb2 = apply_move(nb, opp_mv, opp)

        # Oponente gana de inmediato
        if get_winner(nb2) == opp:
            return False

        # Oponente crea doble amenaza
        if count_immediate_wins(nb2, opp) >= 2:
            return False

    return True


def worst_opponent_wins_after_response(board, mv, player):
    """
    Métrica para clasificar movimientos "menos malos".
    Retorna:
        (has_instant_loss, max_wins_after)

        has_instant_loss = True si alguna respuesta del oponente gana al instante
        max_wins_after  = el máximo número de jugadas ganadoras que obtiene
                          el oponente después de su respuesta.

    Esto se usa cuando no hay movimientos realmente seguros.
    """
    nb = apply_move(board, mv, player)
    opp = -player
    max_wins = 0
    has_instant_loss = False

    for opp_mv in get_valid_moves(nb):
        nb2 = apply_move(nb, opp_mv, opp)

        if get_winner(nb2) == opp:
            # pérdida inmediata → peor caso posible
            return True, 999

        # contabilizamos cuántos wins inmediatos tendría el oponente
        max_wins = max(max_wins, count_immediate_wins(nb2, opp))

    return has_instant_loss, max_wins


# --------------------------------------------
# MCTS Node
# --------------------------------------------

class MCTSNode:
    """
    Nodo del árbol MCTS.
    Guarda estado, estadísticas, hijos y jugadas no expandidas.
    """
    __slots__ = ("parent","children","move_from_parent","player_to_move",
                 "visits","value","untried_moves","state")

    def __init__(self, state, player_to_move, move_from_parent=None):
        self.parent = None
        self.children = {}
        self.move_from_parent = move_from_parent
        self.player_to_move = player_to_move
        self.visits = 0
        self.value = 0.0

        # Ordenamos los movimientos no probados usando la heurística move_priority.
        self.untried_moves = sorted(
            get_valid_moves(state),
            key=lambda c: -move_priority(state, player_to_move, c)
        )

        self.state = state

    def is_fully_expanded(self):
        """Indica si el nodo expandió todos sus hijos posibles."""
        return len(self.untried_moves) == 0

    def best_child_ucb(self, c=EXPLORATION_C):
        """
        Escoge el hijo con mejor UCB (Upper Confidence Bound).
        Balancea exploración vs explotación.
        """
        best = None
        best_score = -1e9

        for _, child in self.children.items():
            if child.visits == 0:
                score = float("inf")
            else:
                q = child.value / child.visits
                score = q + c * math.sqrt(math.log(self.visits)/child.visits)

            if score > best_score:
                best_score = score
                best = child

        return best

    def add_child(self, mv, state_after_move, next_player):
        """
        Agrega un nuevo nodo hijo tras aplicar un movimiento.
        """
        node = MCTSNode(state_after_move, next_player, move_from_parent=mv)
        node.parent = self
        self.children[mv] = node

        if mv in self.untried_moves:
            self.untried_moves.remove(mv)

        return node


# --------------------------------------------
# MCTS principal
# --------------------------------------------

class MCTS:
    """Implementación estándar de Monte Carlo Tree Search."""

    def __init__(self, root_state, root_player, rng):
        self.root = MCTSNode(root_state, root_player)
        self.root_player = root_player
        self.rng = rng

    def search(self, simulations=SIMULATIONS):
        """
        Corre varias simulaciones:
            selección → expansión → rollout → backpropagate
        """

        for _ in range(simulations):
            node = self.root

            # 1. Selección: buscamos nodo no completamente expandido
            while node.is_fully_expanded() and node.children:
                node = node.best_child_ucb()

            # 2. Expansión
            if node.untried_moves:
                moves = node.untried_moves
                # primera opción es normalmente la mejor heurística
                if len(moves) > 1:
                    if self.rng.random() < 0.9:
                        mv = moves[0]
                    else:
                        mv = self.rng.choice(moves[:min(3,len(moves))])
                else:
                    mv = moves[0]

                ns = apply_move(node.state, mv, node.player_to_move)
                node = node.add_child(mv, ns, -node.player_to_move)

            # 3. Rollout (simulación aleatoria guiada)
            reward = self.rollout(node.state, node.player_to_move)

            # 4. Backpropagation
            self.backpropagate(node, reward)

        # Elegimos el mejor hijo por número de visitas (y desempate por valor)
        if not self.root.children:
            return None

        best_move, best_node = max(
            self.root.children.items(),
            key=lambda it: (it[1].visits, it[1].value / max(1,it[1].visits))
        )

        return best_move

    def rollout(self, state, player_to_move):
        """
        Simulación rápida guiada por heurísticas simples:
            - ganar inmediato
            - bloquear inmediato
            - doble amenaza
            - evitar regalar victoria
        """
        board = state.copy()
        cur = player_to_move

        while True:
            w = get_winner(board)
            if w != 0:
                return 1.0 if w == self.root_player else -1.0

            valid = get_valid_moves(board)
            if not valid:
                return -0.1  # empate débil

            # 1. Ganar inmediato si se puede
            wins = immediate_winning_moves(board, cur)
            if wins:
                wins.sort(key=lambda m: abs(m - (COLS-1)/2))
                board = apply_move(board, wins[0], cur)
                cur = -cur
                continue

            # 2. Bloquear victoria inmediata del oponente
            opp = -cur
            opp_wins = immediate_winning_moves(board, opp)
            if opp_wins:
                candidate = None

                # Bloqueo evitando regalar doble
                for mv in opp_wins:
                    if mv not in valid: continue
                    nb = apply_move(board, mv, cur)
                    if count_immediate_wins(nb, opp) == 0:
                        candidate = mv
                        break

                # Si no hay bloqueo seguro, bloquea cualquiera
                if candidate is None:
                    for mv in opp_wins:
                        if mv in valid:
                            candidate = mv
                            break

                board = apply_move(board, candidate, cur)
                cur = -cur
                continue

            # 3. Crear doble amenaza
            double_moves = [mv for mv in valid if creates_double_threat(board, mv, cur)]
            if double_moves:
                double_moves.sort(key=lambda m: abs(m - (COLS-1)/2))
                board = apply_move(board, double_moves[0], cur)
                cur = -cur
                continue

            # 4. Jugar seguro si existe
            safe = [mv for mv in valid if not gives_opponent_any_immediate(board, mv, cur)]
            if safe:
                safe.sort(key=lambda m: abs(m - (COLS-1)/2))
                if len(safe)>=2 and self.rng.random()<0.2:
                    mv = self.rng.choice(safe[:2])
                else:
                    mv = safe[0]
                board = apply_move(board, mv, cur)
                cur = -cur
                continue

            # 5. Caso general: preferir columnas centrales
            order = CENTER_ORDER[:]
            cand = [c for c in order if c in valid]
            if cand:
                mv = cand[0] if self.rng.random()<0.9 else self.rng.choice(cand)
            else:
                mv = self.rng.choice(valid)

            board = apply_move(board, mv, cur)
            cur = -cur

    def backpropagate(self, node, reward):
        """Propaga el resultado hacia arriba por el árbol."""
        while node:
            node.visits += 1
            node.value  += reward
            node = node.parent


# --------------------------------------------
# VictorIA Policy (ACT con bloqueo profundidad-2 + chequeo profundidad-3)
# --------------------------------------------

class VictorIA(Policy):
    """
    Política final:
      - gana inmediato
      - bloquea victoria inmediata (seguro)
      - evita regalar doble o victoria
      - chequeo selectivo profundidad-3
      - heurísticas
      - fallback a MCTS si todo falla
    """
    def __init__(self):
        self.rng = np.random.default_rng(RANDOM_SEED)

    def mount(self):
        """Compatibilidad con framework."""
        return None

    def act(self, s: np.ndarray) -> int:
        """Decide la jugada óptima en el estado s."""
        board = s.copy()

        # Si la partida ya terminó o no hay movimientos válidos
        if get_winner(board) != 0 or not any(board[0] == 0):
            valid = get_valid_moves(board)
            return int(valid[0]) if valid else 0

        player = current_player_from_board(board)
        valid_moves = get_valid_moves(board)
        opp = -player

        # ---------------------------
        # 1. GANAR DE INMEDIATO
        # ---------------------------
        for mv in valid_moves:
            nb = apply_move(board, mv, player)
            if get_winner(nb) == player:
                return int(mv)

        # ---------------------------
        # 2. BLOQUEO INMEDIATO (profundidad-2 seguro)
        # ---------------------------
        opp_immediate = immediate_winning_moves(board, opp)
        if opp_immediate:
            safe_blocks = []
            risky_blocks = []

            for mv in opp_immediate:
                if mv not in valid_moves:
                    continue
                nb = apply_move(board, mv, player)
                wins_after = count_immediate_wins(nb, opp)

                if wins_after == 0:
                    safe_blocks.append(mv)
                else:
                    risky_blocks.append((mv, wins_after))

            if safe_blocks:
                safe_blocks.sort(key=lambda m: abs(m - (COLS-1)/2))
                return int(safe_blocks[0])

            if risky_blocks:
                risky_blocks.sort(key=lambda t: (t[1], abs(t[0] - (COLS-1)/2)))
                return int(risky_blocks[0][0])

        # ---------------------------
        # 3. FILTRO: evitar regalar doble o regalo inmediato
        # ---------------------------
        safe = [
            mv for mv in valid_moves
            if not gives_opponent_double(board, mv, player)
            and not gives_opponent_any_immediate(board, mv, player)
        ]

        # ---------------------------
        # 4. CHEQUEO PROFUNDIDAD-3
        # ---------------------------
        candidates = safe if safe else valid_moves
        depth3_safe = [mv for mv in candidates if is_safe_depth3(board, mv, player)]

        if depth3_safe:
            # Preferir movimientos que creen doble propia
            my_doubles = [mv for mv in depth3_safe if creates_double_threat(board, mv, player)]
            if my_doubles:
                my_doubles.sort(key=lambda m: abs(m - (COLS-1)/2))
                return int(my_doubles[0])

            # Orden heurístico general
            depth3_safe.sort(key=lambda m: -move_priority(board, player, m))
            return int(depth3_safe[0])

        # ---------------------------
        # 5. No hay depth3-safe, pero sí "safe" (profundidad-2)
        #    Elegir el menos malo
        # ---------------------------
        if safe:
            ranked = []
            for mv in safe:
                instant_loss, max_wins = worst_opponent_wins_after_response(board, mv, player)
                ranked.append((instant_loss, max_wins, abs(mv - (COLS-1)/2), mv))

            ranked.sort(key=lambda t: (t[0], t[1], t[2]))
            return int(ranked[0][3])

        # ---------------------------
        # 6. No hay movimientos seguros → minimizar daño global
        # ---------------------------
        scored_all = []
        for mv in valid_moves:
            instant_loss, max_wins = worst_opponent_wins_after_response(board, mv, player)
            scored_all.append((instant_loss, max_wins,
                               -move_priority(board, player, mv),
                               abs(mv - (COLS-1)/2), mv))

        scored_all.sort(key=lambda t: (t[0], t[1], t[2], t[3]))
        candidate_mv = scored_all[0][4] if scored_all else None

        if candidate_mv is not None:
            return int(candidate_mv)

        # ---------------------------
        # 7. Fallback final → MCTS
        # ---------------------------
        mcts = MCTS(board, player, self.rng)
        bm = mcts.search(simulations=SIMULATIONS)

        if bm is None:
            scored = sorted(valid_moves, key=lambda m: -move_priority(board, player, m))
            return int(scored[0])

        return int(bm)
