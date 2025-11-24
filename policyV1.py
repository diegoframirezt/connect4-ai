# policyV1.py
import math
import numpy as np

# Intentamos importar la clase Policy desde connect4.
# Si no está disponible (ejecución local), creamos una clase mínima
# solo para evitar errores en la herencia.
try:
    from connect4.policy import Policy
except ImportError:
    class Policy:
        def mount(self): pass
        def act(self, s): raise NotImplementedError


# ------------------ PARÁMETROS DEL MCTS ------------------

SIMULATIONS = 400           # Número de simulaciones por movimiento
EXPLORATION_C = 1.414       # Constante de exploración UCB1
RANDOM_SEED = 911           # Semilla fija para reproducibilidad

ROWS = 6                    # Filas del tablero de Conecta 4
COLS = 7                    # Columnas del tablero de Conecta 4


# ======================================================================
# ------------------------ HELPERS DEL JUEGO ----------------------------
# ======================================================================

def get_winner(board):
    """
    Determina si hay un ganador en el tablero actual.

    Comprueba:
        - Líneas horizontales
        - Líneas verticales
        - Diagonales (↘ y ↙)

    Returns:
        -1 si gana el jugador rojo
         1 si gana el jugador amarillo
         0 si no hay ganador
    """
    for r in range(ROWS):
        for c in range(COLS):
            p = board[r, c]
            if p == 0:
                continue  # Celda vacía, no puede iniciar línea ganadora

            # Horizontal →
            if c + 3 < COLS and all(board[r, c + i] == p for i in range(4)):
                return int(p)

            # Vertical ↓
            if r + 3 < ROWS and all(board[r + i, c] == p for i in range(4)):
                return int(p)

            # Diagonal ↘
            if r + 3 < ROWS and c + 3 < COLS and all(board[r + i, c + i] == p for i in range(4)):
                return int(p)

            # Diagonal ↙
            if r + 3 < ROWS and c - 3 >= 0 and all(board[r + i, c - i] == p for i in range(4)):
                return int(p)

    return 0  # No hay ganador aún


def is_col_free(board, col):
    """Devuelve True si la columna tiene espacio disponible (la fila superior está vacía)."""
    return board[0, col] == 0


def get_valid_moves(board):
    """Retorna todas las columnas en las que aún se puede jugar."""
    return [c for c in range(COLS) if is_col_free(board, c)]


def apply_move(board, col, player):
    """
    Inserta una ficha del 'player' en la columna 'col'.
    El tablero se copia para no modificar el original.

    player:
        -1 = rojo
         1 = amarillo
    """
    nb = board.copy()
    for r in range(ROWS - 1, -1, -1):  # Empezar desde la fila inferior
        if nb[r, col] == 0:
            nb[r, col] = player
            return nb
    raise ValueError("invalid move (columna llena)")


def current_player_from_board(board):
    """
    Determina quién debe jugar según las fichas presentes:

    Si hay igual cantidad de rojas y amarillas → juega rojo (-1).
    Si hay más rojas → le toca al amarillo (+1).
    """
    reds = int((board == -1).sum())
    yellows = int((board == 1).sum())
    return -1 if reds == yellows else 1


# ======================================================================
# ------------------------- NODO DEL MCTS -------------------------------
# ======================================================================

class MCTSNode:
    """
    Nodo del árbol MCTS.

    __slots__ optimiza memoria, evitando un dict por instancia.
    """
    __slots__ = ("parent", "children", "move_from_parent", "player_to_move",
                 "visits", "value", "untried_moves", "state")

    def __init__(self, state, player_to_move, move_from_parent=None):
        self.parent = None                      # Nodo padre
        self.children = {}                      # Diccionario: mov → nodo hijo
        self.move_from_parent = move_from_parent    # Movimiento que llevó a este estado
        self.player_to_move = player_to_move    # Jugador que debe mover aquí
        self.visits = 0                         # Número de visitas del nodo
        self.value = 0.0                        # Suma acumulada de recompensas
        self.untried_moves = get_valid_moves(state) # Acciones no exploradas aún
        self.state = state                      # Tablero asociado al nodo

    def is_fully_expanded(self):
        """Retorna True si este nodo ya expandió todos los movimientos válidos."""
        return len(self.untried_moves) == 0

    def best_child_ucb(self, c=EXPLORATION_C):
        """
        Selecciona el mejor hijo según el criterio UCB1:

            UCB = Q + c * sqrt(log(N) / n)

        donde:
            Q = valor promedio del nodo hijo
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
        Crea un nodo hijo para el movimiento dado
        y lo registra como hijo del nodo actual.
        """
        node = MCTSNode(state_after_move, next_player, move_from_parent=move)
        node.parent = self
        self.children[move] = node
        if move in self.untried_moves:
            self.untried_moves.remove(move)
        return node


# ======================================================================
# --------------------- MCTS (Monte Carlo Tree Search) -----------------
# ======================================================================

class MCTS:
    """
    Implementación del algoritmo MCTS con recompensa relativa al jugador raíz.

    Esto evita errores típicos donde la recompensa cambia de signo según
    el jugador que visitaba el nodo durante backpropagation.
    """
    def __init__(self, root_state, root_player, rng):
        self.root = MCTSNode(root_state, root_player)   # Nodo raíz del árbol
        self.root_player = root_player                  # Recompensa relativa a este jugador
        self.rng = rng                                  # Random generator (numpy)

    def search(self, simulations=SIMULATIONS):
        """Ejecuta N simulaciones desde la raíz del árbol."""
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

            # ---------- 4) RETROPROPAGACIÓN ----------
            self.backpropagate(node, reward)

        # Seleccionar el movimiento con mayor número de visitas
        if not self.root.children:
            return None  # No hay hijos, movimiento imposible

        return max(
            self.root.children.items(),
            key=lambda item: item[1].visits
        )[0]

    def rollout(self, state, player_to_move):
        """
        Simulación aleatoria hasta estado terminal.

        Recompensas:
            +1 si gana root_player
            -1 si gana el oponente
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
                return -0.1  # Empate ligeramente negativo

            mv = self.rng.choice(valid)
            board = apply_move(board, mv, cur)
            cur = -cur  # Cambiar jugador

    def backpropagate(self, node, reward):
        """
        Sube la recompensa por el árbol sin cambiar signo.
        reward ya está expresada desde root_player.
        """
        while node is not None:
            node.visits += 1
            node.value += reward
            node = node.parent


# ======================================================================
# ------------------------ POLÍTICA: VictorIA ---------------------------
# ======================================================================

class VictorIA(Policy):
    """
    Política final:
        1) Jugar victoria inmediata si existe
        2) Bloquear al rival si tiene victoria inmediata
        3) Usar MCTS para decidir
    """
    def __init__(self):
        self.rng = np.random.default_rng(RANDOM_SEED)  # RNG reproducible

    def mount(self):
        """Método requerido por el framework (noop)."""
        return None

    def act(self, s: np.ndarray) -> int:
        """
        Recibe el estado del tablero y retorna la columna seleccionada.
        """
        board = s.copy()

        # Si el juego terminó o no hay movimientos disponibles
        if get_winner(board) != 0 or not any(board[0] == 0):
            valid = get_valid_moves(board)
            return int(valid[0]) if valid else 0

        player_to_move = current_player_from_board(board)
        valid_moves = get_valid_moves(board)

        # ---------- 1) VICTORIA INMEDIATA ----------
        for mv in valid_moves:
            nb = apply_move(board, mv, player_to_move)
            if get_winner(nb) == player_to_move:
                return int(mv)

        # ---------- 2) BLOQUEO INMEDIATO ----------
        opp = -player_to_move
        for mv in valid_moves:
            nb = apply_move(board, mv, opp)
            if get_winner(nb) == opp:
                return int(mv)

        # ---------- 3) MCTS ----------
        mcts = MCTS(board, player_to_move, self.rng)
        bm = mcts.search(simulations=SIMULATIONS)

        # Si MCTS no devolvió nada, elegir un movimiento aleatorio
        if bm is None:
            return int(self.rng.choice(valid_moves))

        return int(bm)
