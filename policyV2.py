# policyV2.py (versión corregida: evita aplicar dos veces la misma jugada en el rollout)
import math
import numpy as np

# --- compatibilidad para ejecución local vs autograder ---
try:
    from connect4.policy import Policy   # autograder
except ImportError:
    class Policy:                        # ejecución local
        def mount(self): pass
        def act(self, s): raise NotImplementedError

# ----------------- parámetros -----------------
SIMULATIONS = 100
EXPLORATION_C = 1.414
RANDOM_SEED = 911

ROWS = 6
COLS = 7

# ---------- helpers del juego ----------

def get_winner(board):
    for r in range(ROWS):
        for c in range(COLS):
            p = board[r, c]
            if p == 0:
                continue
            if c + 3 < COLS and all(board[r, c + i] == p for i in range(4)):
                return int(p)
            if r + 3 < ROWS and all(board[r + i, c] == p for i in range(4)):
                return int(p)
            if r + 3 < ROWS and c + 3 < COLS and all(board[r + i, c + i] == p for i in range(4)):
                return int(p)
            if r + 3 < ROWS and c - 3 >= 0 and all(board[r + i, c - i] == p for i in range(4)):
                return int(p)
    return 0

def is_col_free(board, col):
    return board[0, col] == 0

def get_valid_moves(board):
    return [c for c in range(COLS) if is_col_free(board, c)]

def apply_move(board, col, player):
    nb = board.copy()
    for r in range(ROWS - 1, -1, -1):
        if nb[r, col] == 0:
            nb[r, col] = player
            return nb
    raise ValueError("invalid move")

def current_player_from_board(board):
    reds = int((board == -1).sum())
    yellows = int((board == 1).sum())
    return -1 if reds == yellows else 1

# ---------- tácticas / detecciones útiles ----------

CENTER_ORDER = sorted(range(COLS), key=lambda c: abs(c - (COLS-1)/2))

def immediate_winning_moves(board, player):
    wins = []
    for mv in get_valid_moves(board):
        nb = apply_move(board, mv, player)
        if get_winner(nb) == player:
            wins.append(mv)
    return wins

def count_immediate_wins(board, player):
    return len(immediate_winning_moves(board, player))

def creates_double_threat(board, mv, player):
    nb = apply_move(board, mv, player)
    return count_immediate_wins(nb, player) >= 2

def gives_opponent_double(board, mv, player):
    opp = -player
    nb = apply_move(board, mv, player)
    return count_immediate_wins(nb, opp) >= 2

def gives_opponent_any_immediate(board, mv, player):
    """
    Comprueba si AL APLICAR mv para 'player' el oponente obtiene alguna victoria inmediata.
    (Esta versión aplica la jugada internamente — úsala cuando NO hayas aplicado aún mv)
    """
    opp = -player
    nb = apply_move(board, mv, player)
    return len(immediate_winning_moves(nb, opp)) > 0

def move_priority(board, player, mv):
    score = 0
    # ganar inmediato
    nb = apply_move(board, mv, player)
    if get_winner(nb) == player:
        return 1000
    opp = -player
    if mv in immediate_winning_moves(board, opp):
        score += 90
    if creates_double_threat(board, mv, player):
        score += 70
    if gives_opponent_double(board, mv, player):
        score -= 200
    if gives_opponent_any_immediate(board, mv, player):
        score -= 150
    center = (COLS - 1) / 2
    score += 10 - abs(mv - center)
    return score

# ---------- Nodo MCTS ----------

class MCTSNode:
    __slots__ = ("parent", "children", "move_from_parent", "player_to_move",
                 "visits", "value", "untried_moves", "state")

    def __init__(self, state, player_to_move, move_from_parent=None):
        self.parent = None
        self.children = {}
        self.move_from_parent = move_from_parent
        self.player_to_move = player_to_move
        self.visits = 0
        self.value = 0.0
        # ordenamos por move_priority (táctica) para mejorar expansión
        self.untried_moves = sorted(get_valid_moves(state),
                                    key=lambda c: -move_priority(state, player_to_move, c))
        self.state = state

    def is_fully_expanded(self):
        return len(self.untried_moves) == 0

    def best_child_ucb(self, c=EXPLORATION_C):
        best_score = -1e9
        best_node = None
        for _, node in self.children.items():
            if node.visits == 0:
                score = float("inf")
            else:
                q = node.value / node.visits
                score = q + c * math.sqrt(math.log(self.visits) / node.visits)
            if score > best_score:
                best_score = score
                best_node = node
        return best_node

    def add_child(self, move, state_after_move, next_player):
        node = MCTSNode(state_after_move, next_player, move_from_parent=move)
        node.parent = self
        self.children[move] = node
        if move in self.untried_moves:
            self.untried_moves.remove(move)
        return node

# ---------- MCTS ----------

class MCTS:
    def __init__(self, root_state, root_player, rng):
        self.root = MCTSNode(root_state, root_player)
        self.root_player = root_player
        self.rng = rng

    def search(self, simulations=SIMULATIONS):
        for _ in range(simulations):
            node = self.root

            # selección
            while node.is_fully_expanded() and node.children:
                node = node.best_child_ucb()

            # expansión
            if node.untried_moves:
                moves = node.untried_moves
                if len(moves) > 1:
                    if self.rng.random() < 0.9:
                        mv = moves[0]
                    else:
                        mv = self.rng.choice(moves[:min(3, len(moves))])
                else:
                    mv = moves[0]
                ns = apply_move(node.state, mv, node.player_to_move)
                node = node.add_child(mv, ns, -node.player_to_move)

            # rollout
            reward = self.rollout(node.state, node.player_to_move)

            # backprop
            self.backpropagate(node, reward)

        if not self.root.children:
            return None
        best_move, best_node = max(self.root.children.items(),
                                  key=lambda item: (item[1].visits, item[1].value / max(1, item[1].visits)))
        return best_move

    def rollout(self, state, player_to_move):
        """
        Rollout corregido: cuando simulamos bloquear, NO volvemos a aplicar la misma mv.
        """
        board = state.copy()
        cur = player_to_move
        while True:
            w = get_winner(board)
            if w != 0:
                return 1.0 if w == self.root_player else -1.0
            valid = get_valid_moves(board)
            if not valid:
                return -0.1

            # 1) si puedo ganar ahora, hacerlo
            wins = immediate_winning_moves(board, cur)
            if wins:
                wins.sort(key=lambda m: abs(m - (COLS-1)/2))
                board = apply_move(board, wins[0], cur)
                cur = -cur
                continue

            # 2) bloquear victorias del oponente (con preferencia por bloqueos que no creen wins)
            opp = -cur
            opp_wins = immediate_winning_moves(board, opp)
            if opp_wins:
                candidate = None
                # buscamos un bloqueo legal que, tras aplicarlo, no deje victorias inmediatas para opp
                for mv in opp_wins:
                    if mv not in valid:
                        continue
                    nb = apply_move(board, mv, cur)   # simulamos bloquear UNA vez
                    # comprobamos en nb si opp aún tiene victorias inmediatas
                    if count_immediate_wins(nb, opp) == 0:
                        candidate = mv
                        break
                if candidate is None:
                    # si no encontramos un bloqueo "seguro", tomamos la primera legal (obligatorio)
                    for mv in opp_wins:
                        if mv in valid:
                            candidate = mv
                            break
                if candidate is not None:
                    board = apply_move(board, candidate, cur)
                    cur = -cur
                    continue

            # 3) crear doble amenaza propia si existe
            double_moves = [mv for mv in valid if creates_double_threat(board, mv, cur)]
            if double_moves:
                double_moves.sort(key=lambda m: abs(m - (COLS-1)/2))
                board = apply_move(board, double_moves[0], cur)
                cur = -cur
                continue

            # 4) evitar regalar victorias simples al oponente
            safe_moves = [mv for mv in valid if not gives_opponent_any_immediate(board, mv, cur)]
            if safe_moves:
                safe_moves.sort(key=lambda m: abs(m - (COLS-1)/2))
                if len(safe_moves) >= 2 and self.rng.random() < 0.2:
                    mv = self.rng.choice(safe_moves[:2])
                else:
                    mv = safe_moves[0]
                board = apply_move(board, mv, cur)
                cur = -cur
                continue

            # 5) fallback center-biased
            order = CENTER_ORDER[:]
            candidates = [c for c in order if c in valid]
            if candidates:
                mv = candidates[0] if self.rng.random() < 0.9 else self.rng.choice(candidates)
            else:
                mv = self.rng.choice(valid)
            board = apply_move(board, mv, cur)
            cur = -cur
            continue

    def backpropagate(self, node, reward):
        while node is not None:
            node.visits += 1
            node.value += reward
            node = node.parent

# ---------- Política ----------

class VictorIA(Policy):
    def __init__(self):
        self.rng = np.random.default_rng(RANDOM_SEED)

    def mount(self):
        return None

    def act(self, s: np.ndarray) -> int:
        board = s.copy()
        if get_winner(board) != 0 or not any(board[0] == 0):
            valid = get_valid_moves(board)
            return int(valid[0]) if valid else 0

        player_to_move = current_player_from_board(board)
        valid_moves = get_valid_moves(board)

        # victoria inmediata
        for mv in valid_moves:
            nb = apply_move(board, mv, player_to_move)
            if get_winner(nb) == player_to_move:
                return int(mv)

        # bloqueo inmediato del rival
        opp = -player_to_move
        opp_immediate = immediate_winning_moves(board, opp)
        if opp_immediate:
            best_block = None
            best_score = -1e9
            for mv in opp_immediate:
                if mv not in valid_moves:
                    continue
                nb = apply_move(board, mv, player_to_move)
                score = 0
                if gives_opponent_double(board, mv, player_to_move):
                    score -= 1000
                if gives_opponent_any_immediate(board, mv, player_to_move):
                    score -= 500
                score += 10 - abs(mv - (COLS-1)/2)
                if score > best_score:
                    best_score = score
                    best_block = mv
            if best_block is not None:
                return int(best_block)

        # evitar dar doble/victoria inmediata al oponente
        safe_moves = [mv for mv in valid_moves if not gives_opponent_double(board, mv, player_to_move) and not gives_opponent_any_immediate(board, mv, player_to_move)]
        if safe_moves:
            my_doubles = [mv for mv in safe_moves if creates_double_threat(board, mv, player_to_move)]
            if my_doubles:
                my_doubles.sort(key=lambda m: abs(m - (COLS-1)/2))
                return int(my_doubles[0])
            # else: dejar que MCTS decida (nodos ya ordenados por priority)
            pass
        else:
            scored = sorted(valid_moves, key=lambda m: -move_priority(board, player_to_move, m))
            return int(scored[0])

        # MCTS
        mcts = MCTS(board, player_to_move, self.rng)
        bm = mcts.search(simulations=SIMULATIONS)
        if bm is None:
            scored = sorted(valid_moves, key=lambda m: -move_priority(board, player_to_move, m))
            return int(scored[0])
        return int(bm)
