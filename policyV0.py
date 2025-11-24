# policyV0.py
import math
import numpy as np

# Intentamos importar la clase Policy desde connect4. 
# Si no existe (por ejemplo al ejecutar localmente sin el paquete),
# definimos una clase mínima Policy1 solo para evitar errores.
try:
    from connect4.policy import Policy
except ImportError:
    class Policy1:
        def mount(self): pass
        def act(self, s): raise NotImplementedError


# ---------------- CONFIGURACIÓN DEL MCTS ----------------

SIMULATIONS = 400           # Número de simulaciones MCTS por decisión
EXPLORATION_C = 1.414       # Constante de exploración UCB1 (≈ sqrt(2))
RANDOM_SEED = 911           # Semilla para reproducibilidad del RNG

ROWS = 6                    # Número de filas del tablero Conecta 4
COLS = 7                    # Número de columnas del tablero Conecta 4


# ======================================================================
# ----------------------- HELPERS DEL JUEGO ----------------------------
# ======================================================================

def get_winner(board):
    """
    Detecta el ganador en un tablero de Connect4.
    Devuelve:
        1  -> ganó jugador amarillo
        -1 -> ganó jugador rojo
        0  -> nadie ha ganado aún
    Revisa horizontal, vertical y diagonales.
    """
    for r in range(ROWS):
        for c in range(COLS):
            p = board[r, c]
            if p == 0:
                continue  # Celda vacía, ignorar

            # Horizontal
            if c + 3 < COLS and all(board[r, c + i] == p for i in range(4)):
                return int(p)

            # Vertical
            if r + 3 < ROWS and all(board[r + i, c] == p for i in range(4)):
                return int(p)

            # Diagonal ↘
            if r + 3 < ROWS and c + 3 < COLS and all(board[r + i, c + i] == p for i in range(4)):
                return int(p)

            # Diagonal ↙
            if r + 3 < ROWS and c - 3 >= 0 and all(board[r + i, c - i] == p for i in range(4)):
                return int(p)

    return 0  # Nadie ha ganado


def is_col_free(board, col):
    """Retorna True si la columna todavía tiene espacio (la celda superior está vacía)."""
    return board[0, col] == 0


def get_valid_moves(board):
    """Retorna todas las columnas válidas donde aún se puede jugar."""
    return [c for c in range(COLS) if is_col_free(board, c)]


def apply_move(board, col, player):
    """
    Inserta una pieza en la columna indicada.
    El jugador:
        -1 = rojo
         1 = amarillo
    Devuelve una copia del nuevo tablero.
    """
    nb = board.copy()
    for r in range(ROWS - 1, -1, -1):  # desde abajo hacia arriba
        if nb[r, col] == 0:
            nb[r, col] = player
            return nb
    raise ValueError("invalid move")  # La columna estaba llena


def current_player_from_board(board):
    """
    Determina cuál jugador debe mover según el conteo de piezas:
        - Si hay igual número de rojas (-1) y amarillas (1), juega rojo.
        - Si hay más rojas, juega amarillo.
    """
    reds = int((board == -1).sum())
    yellows = int((board == 1).sum())
    return -1 if reds == yellows else 1


# ======================================================================
# ------------------------- NODO DEL MCTS ------------------------------
# ======================================================================

class MCTSNode:
    """
    Nodo del árbol MCTS.
    Contiene información de estadísticas y estructura del árbol.
    """
    __slots__ = ("parent", "children", "move_from_parent", "player_to_move",
                 "visits", "value", "untried_moves", "state")

    def __init__(self, state, player_to_move, move_from_parent=None):
        self.parent = None             # Nodo padre
        self.children = {}             # Diccionario: movimiento → nodo hijo
        self.move_from_parent = move_from_parent
        self.player_to_move = player_to_move  # A quién le toca mover en este nodo
        self.visits = 0                # Número de visitas del nodo
        self.value = 0.0               # Suma de recompensas
        self.untried_moves = get_valid_moves(state)  # Movimientos no explorados
        self.state = state             # Tablero correspondiente al nodo

    def is_fully_expanded(self):
        """Retorna True si todos los movimientos ya fueron explorados."""
        return len(self.untried_moves) == 0

    def best_child_ucb(self, c=EXPLORATION_C):
        """
        Selecciona el mejor hijo según la fórmula UCB1:
            score = Q + c * sqrt(log(N) / n)
        donde:
            Q = valor promedio del nodo
            N = visitas del nodo padre
            n = visitas del nodo hijo
        """
        best_score = -1e9
        best_node = None

        for _, node in self.children.items():
            if node.visits == 0:
                score = float("inf")  # Forzar exploración
            else:
                q = node.value / node.visits
                score = q + c * math.sqrt(math.log(self.visits) / node.visits)

            if score > best_score:
                best_score = score
                best_node = node

        return best_node

    def add_child(self, move, state_after_move, next_player):
        """
        Crea un nodo hijo para un movimiento aún no explorado.
        """
        node = MCTSNode(state_after_move, next_player, move_from_parent=move)
        node.parent = self
        self.children[move] = node
        if move in self.untried_moves:
            self.untried_moves.remove(move)
        return node


# ======================================================================
# ---------------------------- MCTS ------------------------------------
# ======================================================================

class MCTS:
    """
    Implementación principal del algoritmo Monte Carlo Tree Search.
    La recompensa se define RELATIVA al jugador raíz.
    """
    def __init__(self, root_state, root_player, rng):
        self.root = MCTSNode(root_state, root_player)  # Nodo raíz
        self.root_player = root_player                 # Importante: referencia del reward
        self.rng = rng                                 # Generador aleatorio numpy

    def search(self, simulations=SIMULATIONS):
        """Realiza N simulaciones MCTS desde la raíz."""
        for _ in range(simulations):
            node = self.root

            # ---------- 1) SELECCIÓN ----------
            while node.is_fully_expanded() and node.children:
                node = node.best_child_ucb()

            # ---------- 2) EXPANSIÓN ----------
            if node.untried_moves:
                mv = self.rng.choice(node.untried_moves)
                ns = apply_move(node.state, mv, node.player_to_move)
                node = node.add_child(mv, ns, -node.player_to_move)

            # ---------- 3) SIMULACIÓN ----------
            reward = self.rollout(node.state, node.player_to_move)

            # ---------- 4) PROPAGACIÓN ----------
            self.backpropagate(node, reward)

        # Escoger el hijo con más visitas (no el mejor UCB)
        if not self.root.children:
            return None

        return max(self.root.children.items(), key=lambda item: item[1].visits)[0]

    def rollout(self, state, player_to_move):
        """
        Ejecución aleatoria hasta terminal.
        Recompensa:
            +1 si gana root_player
            -1 si pierde root_player
            -0.1 si hay empate
        """
        board = state.copy()
        cur = player_to_move

        while True:
            w = get_winner(board)
            if w != 0:
                return 1.0 if w == self.root_player else -1.0

            valid = get_valid_moves(board)
            if not valid:
                return -0.1  # Empate débilmente malo

            mv = self.rng.choice(valid)
            board = apply_move(board, mv, cur)
            cur = -cur  # Alternar jugador

    def backpropagate(self, node, reward):
        """
        Propaga el reward hacia arriba.
        El reward ya está expresado relativo al jugador raíz,
        por lo que NO se invierte signo durante la propagación.
        """
        while node is not None:
            node.visits += 1
            node.value += reward
            node = node.parent


# ======================================================================
# ------------------------- POLÍTICA FINAL -----------------------------
# ======================================================================

class VictorIA(Policy1):
    """
    Política final que usa:
        1) Victoria inmediata
        2) Bloqueo inmediato
        3) MCTS
    """

    def __init__(self):
        # RNG con semilla fija para resultados reproducibles
        self.rng = np.random.default_rng(RANDOM_SEED)

    def mount(self):
        """Este método lo exige el framework; no necesitamos hacer nada."""
        return None

    def act(self, s: np.ndarray) -> int:
        """
        Recibe el tablero actual y devuelve la columna a jugar.
        """
        board = s.copy()

        # Si el juego ya acabó o no hay movimientos, devolver cualquiera válido
        if get_winner(board) != 0 or not any(board[0] == 0):
            valid = get_valid_moves(board)
            return int(valid[0]) if valid else 0

        player_to_move = current_player_from_board(board)
        valid_moves = get_valid_moves(board)

        # ---------- 1) Victoria inmediata ----------
        for mv in valid_moves:
            nb = apply_move(board, mv, player_to_move)
            if get_winner(nb) == player_to_move:
                return int(mv)

        # ---------- 2) Bloqueo inmediato ----------
        opp = -player_to_move
        for mv in valid_moves:
            nb = apply_move(board, mv, opp)
            if get_winner(nb) == opp:
                return int(mv)

        # ---------- 3) MCTS ----------
        mcts = MCTS(board, player_to_move, self.rng)
        bm = mcts.search(simulations=SIMULATIONS)

        # Fallback: si MCTS no devuelve nada, elegir aleatorio válido
        if bm is None:
            return int(self.rng.choice(valid_moves))

        return int(bm)
