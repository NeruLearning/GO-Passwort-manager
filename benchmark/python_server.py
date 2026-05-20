from fastapi import FastAPI
from pydantic import BaseModel
import uvicorn

app = FastAPI()

class Payload(BaseModel):
    name: str
    value: str

@app.post("/test")
async def test(payload: Payload):
    return {"status": "ok"}

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8001)
