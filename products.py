import json
import os
import re
import sys
from decimal import Decimal

DATA_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "products.json")

EDITABLE_FIELDS = {"name", "price", "quantity"}
REQUIRED_PRODUCT_KEYS = {"id", "name", "price", "quantity"}

PRICE_PATTERN = re.compile(r"\d+(\.\d{1,2})?")
COUNT_PATTERN = re.compile(r"\d+")

CENT = Decimal("0.01")

EXIT_OK = 0
EXIT_ID_OR_FILE_ERROR = 1
EXIT_USAGE_ERROR = 2


def fail(message, code=EXIT_USAGE_ERROR):
    print(f"Error: {message}", file=sys.stderr)
    sys.exit(code)


def load_data():
    if not os.path.exists(DATA_FILE):
        return {"next_id": 1, "products": []}
    try:
        with open(DATA_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
    except (json.JSONDecodeError, UnicodeDecodeError):
        fail(f"{DATA_FILE} contains broken JSON; fix or remove it first", EXIT_ID_OR_FILE_ERROR)
    except OSError as e:
        fail(f"cannot read {DATA_FILE}: {e}", EXIT_ID_OR_FILE_ERROR)
    if not isinstance(data, dict) or not isinstance(data.get("products"), list):
        fail(f"{DATA_FILE} has an unexpected structure; fix or remove it first", EXIT_ID_OR_FILE_ERROR)
    well_formed = all(
        isinstance(p, dict)
        and REQUIRED_PRODUCT_KEYS <= p.keys()
        and isinstance(p["id"], int)
        and isinstance(p["name"], str)
        and isinstance(p["price"], str)
        and isinstance(p["quantity"], int)
        for p in data["products"]
    )
    if not well_formed:
        fail(f"{DATA_FILE} has an unexpected structure; fix or remove it first", EXIT_ID_OR_FILE_ERROR)
    next_id = data.get("next_id")
    if not isinstance(next_id, int) or next_id < 1:
        data["next_id"] = max((p["id"] for p in data["products"]), default=0) + 1
    return data


def save_data(data):
    temp_file = DATA_FILE + ".tmp"
    try:
        with open(temp_file, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
            f.write("\n")
        os.replace(temp_file, DATA_FILE)
    except OSError as e:
        if os.path.exists(temp_file):
            try:
                os.remove(temp_file)
            except OSError:
                pass
        fail(f"cannot save {DATA_FILE}: {e}", EXIT_ID_OR_FILE_ERROR)


def parse_id(text):
    try:
        value = int(text)
    except ValueError:
        fail(f"id must be a whole number, got '{text}'")
    if value < 1:
        fail("id must be a positive whole number")
    return value


def find_product(data, product_id):
    for product in data["products"]:
        if product["id"] == product_id:
            return product
    return None


def parse_pairs(args, allowed):
    if len(args) % 2 != 0:
        fail("expected --option value pairs, e.g. --name \"Notebook\" --price 3.75 --quantity 15")
    pairs = {}
    for i in range(0, len(args), 2):
        option, value = args[i], args[i + 1]
        key = option[2:] if option.startswith("--") else ""
        if key not in allowed:
            fail(f"unknown option '{option}', expected one of: {', '.join('--' + a for a in sorted(allowed))}")
        if key in pairs:
            fail(f"duplicate option '{option}'")
        pairs[key] = value
    return pairs


def clean_count(text, label):
    value = text.strip()
    if not COUNT_PATTERN.fullmatch(value):
        if "-" in value:
            fail(f"{label} cannot be negative, got '{value}'")
        fail(f"{label} must be a whole number (zero or more), got '{value}'")
    return int(value)


def clean_price(text):
    price = text.strip()
    if "$" in price:
        fail(f"price cannot contain a $ sign, got '{price}'")
    if not PRICE_PATTERN.fullmatch(price):
        if "-" in price:
            fail(f"price cannot be negative, got '{price}'")
        fail(f"price must be a number with at most two decimal places, like 4.50, got '{price}'")
    return str(Decimal(price).quantize(CENT))


def clean_fields(fields):
    cleaned = {}
    if "name" in fields:
        name = fields["name"].strip()
        if not name:
            fail("name cannot be blank")
        cleaned["name"] = name
    if "price" in fields:
        cleaned["price"] = clean_price(fields["price"])
    if "quantity" in fields:
        cleaned["quantity"] = clean_count(fields["quantity"], "quantity")
    return cleaned


def print_json(value):
    print(json.dumps(value))


def cmd_add(args):
    fields = clean_fields(parse_pairs(args, EDITABLE_FIELDS))
    missing = EDITABLE_FIELDS - fields.keys()
    if missing:
        fail(f"missing required field(s): {', '.join(sorted(missing))}")
    data = load_data()
    product = {
        "id": data["next_id"],
        "name": fields["name"],
        "price": fields["price"],
        "quantity": fields["quantity"],
    }
    data["next_id"] += 1
    data["products"].append(product)
    save_data(data)
    print_json(product)


def cmd_list(args):
    if args:
        fail("usage: python3 products.py list")
    products = load_data()["products"]
    print_json(products)


def cmd_lowstock(args):
    pairs = parse_pairs(args, {"threshold"})
    if not pairs:
        fail("usage: python3 products.py lowstock --threshold <count>")
    threshold = clean_count(pairs["threshold"], "threshold")
    low = [p for p in load_data()["products"] if p["quantity"] <= threshold]
    low.sort(key=lambda p: (p["quantity"], p["id"]))
    print_json(low)


def cmd_get(args):
    if len(args) != 1:
        fail("usage: python3 products.py get <id>")
    data = load_data()
    product_id = parse_id(args[0])
    product = find_product(data, product_id)
    if product is None:
        fail(f"no product with id {product_id}", EXIT_ID_OR_FILE_ERROR)
    print_json(product)


def cmd_update(args):
    if not args:
        fail("usage: python3 products.py update <id> [--name <name>] [--price <price>] [--quantity <quantity>]")
    data = load_data()
    product_id = parse_id(args[0])
    product = find_product(data, product_id)
    if product is None:
        fail(f"no product with id {product_id}", EXIT_ID_OR_FILE_ERROR)
    fields = clean_fields(parse_pairs(args[1:], EDITABLE_FIELDS))
    if not fields:
        fail("provide at least one field to update")
    product.update(fields)
    save_data(data)
    print_json(product)


def cmd_delete(args):
    if len(args) != 2 or args[1] != "--yes":
        fail("delete needs --yes to run, e.g. python3 products.py delete 2 --yes")
    data = load_data()
    product_id = parse_id(args[0])
    product = find_product(data, product_id)
    if product is None:
        fail(f"no product with id {product_id}", EXIT_ID_OR_FILE_ERROR)
    data["products"] = [p for p in data["products"] if p["id"] != product_id]
    save_data(data)
    print_json({"deleted_id": product_id})


COMMANDS = {
    "add": cmd_add,
    "list": cmd_list,
    "lowstock": cmd_lowstock,
    "get": cmd_get,
    "update": cmd_update,
    "delete": cmd_delete,
}


def print_usage():
    print("""Inventory tool

Usage:
  python3 products.py [--file <path>] <command> [options]

Commands:
  add --name <name> --price <price> --quantity <quantity>
  list
  lowstock --threshold <count>
      show products with quantity at or below <count>, lowest first
  get <id>
  update <id> [--name <name>] [--price <price>] [--quantity <quantity>]
  delete <id> --yes
      deletes only when --yes is given, otherwise refuses

The data file defaults to products.json next to this script.
Read-only commands never create it; the first successful add does.

Exit codes:
  0  success
  1  product id not found, or a data file problem
  2  wrong command or invalid values

Example:
  python3 products.py add --name "Notebook" --price 3.75 --quantity 15
  python3 products.py --file demo.json lowstock --threshold 5""")


def main():
    global DATA_FILE
    args = sys.argv[1:]
    if args and args[0] == "--file":
        if len(args) < 2:
            fail("usage: python3 products.py --file <path> <command> [options]")
        DATA_FILE = args[1]
        args = args[2:]
    if not args:
        print_usage()
        sys.exit(EXIT_USAGE_ERROR)
    if args[0] in ("-h", "--help"):
        print_usage()
        sys.exit(EXIT_OK)
    handler = COMMANDS.get(args[0])
    if handler is None:
        fail(f"unknown command '{args[0]}', available commands: {', '.join(COMMANDS)}")
    handler(args[1:])


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except KeyboardInterrupt:
        print()
        fail("interrupted")
    except OSError as e:
        fail(f"file problem: {e}", EXIT_ID_OR_FILE_ERROR)
    except Exception as e:
        fail(str(e))
